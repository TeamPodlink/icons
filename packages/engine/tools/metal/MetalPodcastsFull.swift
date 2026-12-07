// From the recomposer archive, July 2026 Apple Podcasts calibration.
// Full-fidelity Metal recreation of the macOS 27 Podcasts Liquid Glass icon.
//
// Procedural: body gradient, disk fills (sharp analytic edges), the person's
// Liquid Glass refraction (calibrated law + gather blur). Measured data as
// textures:
//   hfield.f32        calibrated glass height field (law A0/R0/pw, r3x2)
//   person.u8         person silhouette mask
//   bodyA.u8          body squircle alpha
//   body_sd.f32       signed distance to the body edge (canvas border = outside)
//   body_lut.f32      body lighting field, (normal-angle x depth) LUT measured
//                     on squircle-exploration.icon (additive, neutral)
//   disk_lut_d{1,2}.rg32f  per-disk affine material response k,c by
//                     (angle x radial-d in [-40,70]) measured on the diskcal
//                     icons at two gray levels: out = k*bg + fill + c
//                     (covers spec rims, dark contour, AND the drop shadow)
//   person_shadow.f32 person drop shadow (sigma 23, dy 33, fit on the real icon)
//   lightmap.rgba32f  measured person lighting field (GT minus pass-1 render;
//                     the specular pass is not yet parameterized)
//   alpha_real.f32    per-row white-overlay alpha of the real person material
//
// Usage: MetalPodcastsFull <scratchdir> <out.png> [nolightmap|L0|L1|L2]
//   L0 = body only, L1 = + outer disk, L2 = + inner disk (person hidden),
//   default = full icon; "nolightmap" = full icon without the lighting field
import Metal
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
import Foundation

let S = CommandLine.arguments[1]
let outPath = CommandLine.arguments[2]
let mode = CommandLine.arguments.count > 3 ? CommandLine.arguments[3] : "full"
let useLightmap = mode != "nolightmap" && mode != "L0" && mode != "L1" && mode != "L2"
let level = mode == "L0" ? 0 : (mode == "L1" ? 1 : (mode == "L2" ? 2 : 3))
let N = 1024
func loadF32(_ p: String) -> [Float] { let d = FileManager.default.contents(atPath: p)!; return d.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) } }
func loadU8(_ p: String) -> [UInt8] { return [UInt8](FileManager.default.contents(atPath: p)!) }

let src = """
#include <metal_stdlib>
using namespace metal;
constant float ETA = 1.0/1.5;
constant bool USE_LIGHTMAP = __ULM__;
constant int LEVEL = __LEVEL__;   // 0 body, 1 +disk1, 2 +disk2, 3 full

float erf_a(float v) {
    float s = sign(v), a = fabs(v);
    float t = 1.0/(1.0+0.3275911*a);
    float y = 1.0 - (((((1.061405429*t - 1.453152027)*t) + 1.421413741)*t - 0.284496736)*t + 0.254829592)*t*exp(-a*a);
    return s*y;
}
float band(float d, float halfw) { return clamp(halfw - fabs(d) + 0.5, 0.0, 1.0); }
// ---- analytic body squircle ----
// The body = full 1024 canvas rect intersected with four corner curves.
// Corner curve fit (45-deg frame, even polynomial, boundary rms 0.035px
// vs the 4096 render; the flats have NO boundary — the canvas clips them).
constant float SMAX = 216.017655;
constant float CPOLY[7] = {110.09643231, 79.29387195, 133.77320648, -341.60585178, 548.33037253, -465.92196193, 153.46318209};
float2 corner_f(float t) {   // f(t), f'(t)
    float v = t/SMAX, v2 = v*v;
    float r = CPOLY[0], rp = 0.0, pw = 1.0;
    for (int k = 1; k < 7; k++) {
        rp += CPOLY[k]*2.0*float(k)*pw*v/SMAX;
        pw *= v2;
        r += CPOLY[k]*pw;
    }
    return float2(r, rp);
}
float3 body_sdf(float2 p) {  // (signed distance inside-positive, outward normal xy)
    float ddx = min(p.x, 1024.0-p.x), ddy = min(p.y, 1024.0-p.y);
    float jx = p.x < 1024.0-p.x ? 1.0 : -1.0;
    float jy = p.y < 1024.0-p.y ? 1.0 : -1.0;
    float dr = min(ddx, ddy);
    float2 rectN = ddx < ddy ? float2(-jx, 0.0) : float2(0.0, -jy);
    float sc = (ddx-ddy)*0.70710678, qc = (ddx+ddy)*0.70710678;
    float t = clamp(sc, -SMAX, SMAX);
    for (int i = 0; i < 3; i++) {
        float2 fr = corner_f(t);
        float g = (t-sc) + (fr.x-qc)*fr.y;
        t = clamp(t - g/(1.0+fr.y*fr.y), -SMAX, SMAX);
    }
    float2 fr = corner_f(t);
    float L = sqrt(1.0+fr.y*fr.y);
    float dc = ((qc-fr.x) - (sc-t)*fr.y)/L;
    float ns = fr.y/L, nq = -1.0/L;
    float2 cN = float2((ns+nq)*0.70710678*jx, (-ns+nq)*0.70710678*jy);
    bool useC = dc < dr;
    return float3(useC ? dc : dr, useC ? cN.x : rectN.x, useC ? cN.y : rectN.y);
}
float seg(float v, float p0, float a0, float p1, float a1) {
    return mix(a0, a1, clamp((v-p0)/max(p1-p0, 1e-6), 0.0, 1.0));
}
// one Liquid Glass disk layer via its measured affine response LUT:
// out = k(angle,d)*bg + c(angle,d) over the edge band d in [-40, 70]
// (covers fill edge, spec rims, dark contour, and the drop shadow);
// analytic additive fill in the interior beyond the band.
float3 disk_layer(float3 col, float2 p, float2 ctr, float R,
                  float fillTopY, float fillSpan, float fillA0, float fillA1,
                  texture2d<float, access::sample> lut) {
    constexpr sampler smp(filter::linear, address::clamp_to_edge, coord::pixel);
    float2 rel = p - ctr;
    float d = length(rel) - R;
    if (d >= 70.0) { return col; }
    // additive fill with sharp analytic edge coverage (kept out of the LUT so
    // the fill-edge AA stays crisp under supersampling)
    float v = clamp((p.y - fillTopY)/fillSpan, 0.0, 1.0);
    float fill = 255.0*mix(fillA0, fillA1, v)*clamp(0.5 - d, 0.0, 1.0);
    if (d <= -40.0) { return col + fill; }
    float ang = atan2(rel.y, rel.x);
    float vrow = (ang + M_PI_F)/(2.0*M_PI_F)*180.0;   // 181 rows, row 180 = wrap
    float u = (d + 40.0)/0.25;
    float2 kc = lut.sample(smp, float2(clamp(u, 0.0, 439.0) + 0.5, vrow + 0.5)).rg;
    return kc.x*col + fill + kc.y;
}
// background behind the person: body gradient + disk stack. NOTE: the
// person's shadow is NOT in the background — A/B on the real icon shows the
// shadow does not composite under the translucency-0.4 glass (it does under
// the translucency-1.0 exploration icon; material-dependent).
float3 bgcolor(float2 p,
               texture2d<float, access::sample> d1lut,
               texture2d<float, access::sample> d2lut,
               texture2d<float, access::sample> pshtex) {
    constexpr sampler smp(filter::linear, address::clamp_to_edge, coord::pixel);
    float t = p.y/1024.0;
    float3 col = float3(mix(137.0,110.0,t), mix(64.0,50.0,t), mix(189.0,154.0,t));
    if (LEVEL < 1) { return clamp(col, 0.0, 255.0); }
    col = disk_layer(col, p, float2(512.0, 474.0), 372.0, 102.0, 744.0, 0.18, 0.125, d1lut);
    if (LEVEL < 2) { return clamp(col, 0.0, 255.0); }
    col = disk_layer(col, p, float2(512.0, 466.0), 232.0, 234.0, 464.0, 0.175, 0.128, d2lut);
    return clamp(col, 0.0, 255.0);
}
kernel void render(texture2d<float, access::sample> htex   [[texture(0)]],
                   texture2d<float, access::sample> ptex   [[texture(1)]],
                   texture2d<float, access::write>  outt   [[texture(2)]],
                   texture2d<float, access::sample> pshtex [[texture(3)]],
                   texture2d<float, access::sample> lmtex  [[texture(4)]],
                   texture2d<float, access::sample> luttex [[texture(5)]],
                   texture2d<float, access::sample> d1lut  [[texture(6)]],
                   texture2d<float, access::sample> d2lut  [[texture(7)]],
                   device const float* alphaCurve [[buffer(0)]],
                   uint2 gid [[thread_position_in_grid]]) {
    if (gid.x >= 1024 || gid.y >= 1024) return;
    constexpr sampler smp(filter::linear, address::clamp_to_edge, coord::pixel);
    float4 acc = float4(0.0);
    for (int sy = 0; sy < 2; sy++) for (int sx = 0; sx < 2; sx++) {
        float2 p = float2(float(gid.x) + 0.25 + 0.5*float(sx), float(gid.y) + 0.25 + 0.5*float(sy));
        float3 body = body_sdf(p);
        float bodyA = clamp(body.x + 0.5, 0.0, 1.0);
        if (bodyA < 0.002) { continue; }
        float3 col = bgcolor(p, d1lut, d2lut, pshtex);
        float pm = LEVEL < 3 ? 0.0 : ptex.sample(smp, p).r;
        if (pm > 0.0) {
            // calibrated Liquid Glass: Snell offsets from the height field,
            // deflection-proportional gather blur, measured white overlay
            float e = 0.75;
            float hc = htex.sample(smp, p).r;
            float hx = (htex.sample(smp, p + float2(e,0)).r - htex.sample(smp, p - float2(e,0)).r) / (2.0*e);
            float hy = (htex.sample(smp, p + float2(0,e)).r - htex.sample(smp, p - float2(0,e)).r) / (2.0*e);
            float nz = 1.0 / sqrt(hx*hx + hy*hy + 1.0);
            float nx = -hx*nz, ny = -hy*nz;
            float cosi = nz;
            float k = max(0.0, 1.0 - ETA*ETA*(1.0 - cosi*cosi));
            float coef = ETA*cosi - sqrt(k);
            float tz = -ETA + coef*nz;
            float2 off = float2(coef*nx, coef*ny) / max(fabs(tz), 1e-3) * hc;
            float sig = 0.8 + 0.04*length(off);
            const float2 taps[13] = {float2(0,0), float2(-1,0), float2(1,0), float2(0,-1), float2(0,1),
                float2(-0.7,-0.7), float2(0.7,-0.7), float2(-0.7,0.7), float2(0.7,0.7),
                float2(-0.5,0), float2(0.5,0), float2(0,-0.5), float2(0,0.5)};
            float3 disp = float3(0.0);
            for (int t = 0; t < 13; t++) { disp += bgcolor(p + off + taps[t]*sig, d1lut, d2lut, pshtex); }
            disp /= 13.0;
            float a = alphaCurve[clamp(int(p.y), 0, 1023)];
            float3 glass = disp*(1.0-a) + 255.0*a;
            col = mix(col, glass, pm);
        }
        // person drop shadow: outside the silhouette only. ictool shadows are
        // ADDITIVE-CONSTANT (background-independent darkening — proven by the
        // two-gray disk experiment and the shadows-revisited fits, which beat
        // the multiplicative form on every instrument). Real-icon fit:
        // sigma 23, dy 29, amplitude 17.385/255.
        // December 2026 ictool A/B measurements supersede this fit. The
        // header's sigma 23 and dy +33 fit multiplicative darkening. Alpha
        // 0.1014 describes peak darkening. The additive fit failed the
        // retest. See pipeline/README.md.
        if (LEVEL >= 3) {
            float shv = pshtex.sample(smp, p).r * (1.0 - pm);
            col = max(col - 17.385*shv, 0.0);
        }
        // measured person lighting field (specular pass; premasked in the bake)
        if (USE_LIGHTMAP) { col += lmtex.sample(smp, p).rgb; }
        // body Liquid Glass lighting: measured (normal-angle x depth) LUT from
        // squircle-exploration.icon (neutral additive field, clamps naturally).
        // Replaces the old rim bands / vignette / edge rim / corner glows.
        if (body.x < 48.0) {
            float phi = atan2(body.z, body.y);                    // analytic outward normal
            float v = (phi + M_PI_F)/(2.0*M_PI_F)*180.0;          // 0..180 rows (row 180 = wrap copy)
            float u = (body.x - (-4.0))/0.25;                     // depth bins, D0=-4, DS=0.25
            // clamp to the d>=0 bins: the d<0 LUT rows were measured on the
            // transparent premultiplied fringe of the gray icon and are bogus
            col += luttex.sample(smp, float2(clamp(u, 16.5, 207.0) + 0.5, v + 0.5)).r;
        }
        col = clamp(col, 0.0, 255.0);
        acc += float4(col*bodyA, 255.0*bodyA);
    }
    acc /= 4.0;
    // ordered dither before 8-bit quantization (host floor()s): interleaved
    // gradient noise, matching ictool's dithered gradients (undithered, the
    // 27-level body gradient bands visibly)
    float ign = fract(52.9829189*fract(0.06711056*float(gid.x) + 0.00583715*float(gid.y)));
    acc.rgb += ign;
    acc.a += 0.5;
    outt.write(acc/255.0, gid);
}
"""
setbuf(stdout, nil)
guard let dev = MTLCreateSystemDefaultDevice() else { print("NO METAL DEVICE"); exit(3) }
var lib: MTLLibrary!
do { lib = try dev.makeLibrary(source: src.replacingOccurrences(of: "__ULM__", with: useLightmap ? "true" : "false")
                                       .replacingOccurrences(of: "__LEVEL__", with: String(level)), options: nil) }
catch { print("MSL ERROR: \(error)"); exit(2) }
let fn = lib.makeFunction(name: "render")!
let pso = try! dev.makeComputePipelineState(function: fn)
func texF32(_ vals: [Float]) -> MTLTexture {
    let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .r32Float, width: N, height: N, mipmapped: false)
    d.usage = [.shaderRead]; let t = dev.makeTexture(descriptor: d)!
    vals.withUnsafeBufferPointer { t.replace(region: MTLRegionMake2D(0,0,N,N), mipmapLevel: 0, withBytes: $0.baseAddress!, bytesPerRow: N*4) }
    return t
}
func texRGBA32(_ vals: [Float]) -> MTLTexture {
    let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba32Float, width: N, height: N, mipmapped: false)
    d.usage = [.shaderRead]; let t = dev.makeTexture(descriptor: d)!
    vals.withUnsafeBufferPointer { t.replace(region: MTLRegionMake2D(0,0,N,N), mipmapLevel: 0, withBytes: $0.baseAddress!, bytesPerRow: N*16) }
    return t
}
let h = texF32(loadF32(S + "/hfield.f32"))
let p = texF32(loadU8(S + "/person.u8").map { Float($0)/255.0 })
let psh = texF32(loadF32(S + "/person_shadow.f32"))
let lmPath = S + "/lightmap.rgba32f"
let lmVals: [Float] = FileManager.default.fileExists(atPath: lmPath) ? loadF32(lmPath) : [Float](repeating: 0, count: N*N*4)
let lm = texRGBA32(lmVals)
// body lighting LUT: 181 rows (phi, row 180 = wrap copy) x 208 cols (depth)
let lutVals = loadF32(S + "/body_lut.f32")
let lutDesc = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .r32Float, width: 208, height: 181, mipmapped: false)
lutDesc.usage = [.shaderRead]
let lut = dev.makeTexture(descriptor: lutDesc)!
lutVals.withUnsafeBufferPointer { lut.replace(region: MTLRegionMake2D(0,0,208,181), mipmapLevel: 0, withBytes: $0.baseAddress!, bytesPerRow: 208*4) }
func texRG(_ path: String, w: Int, hgt: Int) -> MTLTexture {
    let vals = loadF32(path)
    let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rg32Float, width: w, height: hgt, mipmapped: false)
    d.usage = [.shaderRead]; let t = dev.makeTexture(descriptor: d)!
    vals.withUnsafeBufferPointer { t.replace(region: MTLRegionMake2D(0,0,w,hgt), mipmapLevel: 0, withBytes: $0.baseAddress!, bytesPerRow: w*8) }
    return t
}
let d1lutT = texRG(S + "/disk_lut_d1.rg32f", w: 440, hgt: 181)
let d2lutT = texRG(S + "/disk_lut_d2.rg32f", w: 440, hgt: 181)
let alpha = loadF32(S + "/alpha_real.f32")
let abuf = dev.makeBuffer(bytes: alpha, length: alpha.count*4)!
let od = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba32Float, width: N, height: N, mipmapped: false)
od.usage = [.shaderWrite, .shaderRead]
let ot = dev.makeTexture(descriptor: od)!
let q = dev.makeCommandQueue()!; let cb = q.makeCommandBuffer()!; let ce = cb.makeComputeCommandEncoder()!
ce.setComputePipelineState(pso)
ce.setTexture(h, index: 0); ce.setTexture(p, index: 1); ce.setTexture(ot, index: 2)
ce.setTexture(psh, index: 3); ce.setTexture(lm, index: 4); ce.setTexture(lut, index: 5); ce.setTexture(d1lutT, index: 6); ce.setTexture(d2lutT, index: 7)
ce.setBuffer(abuf, offset: 0, index: 0)
ce.dispatchThreads(MTLSize(width: N, height: N, depth: 1), threadsPerThreadgroup: MTLSize(width: 16, height: 16, depth: 1))
ce.endEncoding(); cb.commit(); cb.waitUntilCompleted()
var raw = [Float](repeating: 0, count: N*N*4)
ot.getBytes(&raw, bytesPerRow: N*16, from: MTLRegionMake2D(0,0,N,N), mipmapLevel: 0)
var px = [UInt8](repeating: 0, count: N*N*4)
for i in 0..<N*N {
    for c in 0..<4 { px[i*4+c] = UInt8(max(0, min(255, raw[i*4+c]*255.0))) }
}
let cs = CGColorSpace(name: CGColorSpace.sRGB)!
let ctx = CGContext(data: &px, width: N, height: N, bitsPerComponent: 8, bytesPerRow: N*4, space: cs, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
let img = ctx.makeImage()!
let dst = CGImageDestinationCreateWithURL(URL(fileURLWithPath: outPath) as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(dst, img, nil)
CGImageDestinationFinalize(dst)
print("wrote \(outPath) (level \(level), lightmap: \(useLightmap))")
