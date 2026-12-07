// From the recomposer archive, July 2026 Apple Podcasts calibration.
import Metal
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
import Foundation

let S = CommandLine.arguments[1]
let outPath = CommandLine.arguments[2]
// optional 3rd arg: "zebra" renders the folding-icon calibration background
// (ring circles as measured from the ictool render: scaled circle1 copies,
// centers drift linearly because scaling is about the canvas center)
// optional 3rd arg selects the background: "flat" (default), "zebra"
// (folding-icon rings), or "checker" (checkerboard icon grid)
let bgMode = CommandLine.arguments.count > 3 ? CommandLine.arguments[3] : "flat"
let zebra = bgMode == "zebra"
let checker = bgMode == "checker"
let N = 1024
func loadF32(_ p: String) -> [Float] { let d = FileManager.default.contents(atPath: p)!; return d.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) } }
func loadU8(_ p: String) -> [UInt8] { return [UInt8](FileManager.default.contents(atPath: p)!) }

let src = """
#include <metal_stdlib>
using namespace metal;
constant float ETA = 1.0/1.5;
constant bool ZEBRA = \(zebra);
constant bool CHECKER = \(checker);
// gather blur calibrated on the checkerboard icon: sigma = 0.8 + 0.04*|offset|
constant float BLUR_S0 = 0.8;
constant float BLUR_S1 = 0.04;
// folding-icon ring boundaries as measured from a person-hidden ictool render
// (fit rms <=0.09px): 14 scaled circle1 copies, each with its own center
// (scaling is about the canvas center, so centers drift with scale).
// Innermost disk is black; colors alternate; outside all disks = body gray.
constant float RRHO[14] = {33.448, 66.926, 100.401, 133.878, 167.355, 200.832, 234.308, 267.786, 301.261, 334.739, 371.936, 409.130, 464.970, 502.237};
constant float RCY[14]  = {508.457, 505.034, 501.615, 498.196, 494.774, 491.356, 487.935, 484.516, 481.095, 477.674, 473.875, 470.075, 464.284, 460.365};
float3 bgcolor(float2 p) {
    if (ZEBRA) {
        int cnt = 0;
        for (int i = 0; i < 14; i++) {
            if (distance(p, float2(511.875, RCY[i])) <= RRHO[i]) cnt++;
        }
        if (cnt == 0) return float3(128.6);
        return float3(cnt % 2 == 1 ? 255.0 : 0.0);
    }
    if (CHECKER) {
        // grid measured from the ictool render: x pitch 16.06257 phase 13.9123,
        // y pitch 16.0 phase 15.8753; (i+j) even = black
        int i = int(floor((p.x - 13.9123) / 16.06257));
        int j = int(floor((p.y - 15.8753) / 16.0));
        return float3(((i + j) % 2 + 2) % 2 == 1 ? 255.0 : 0.0);
    }
    float2 c1 = float2(512.0, 474.0), c2 = float2(512.0, 466.0);
    float v = 128.6;
    if (distance(p, c1) <= 372.0) v = 172.0;
    if (distance(p, c2) <= 232.0) v = 218.0;
    return float3(v);
}
kernel void render(texture2d<float, access::sample> htex [[texture(0)]],
                   texture2d<float, access::sample> ptex [[texture(1)]],
                   texture2d<float, access::sample> btex [[texture(2)]],
                   device const float* alphaCurve [[buffer(0)]],
                   texture2d<float, access::write> outt [[texture(3)]],
                   texture2d<float, access::sample> boosttex [[texture(4)]],
                   uint2 gid [[thread_position_in_grid]]) {
    if (gid.x >= 1024 || gid.y >= 1024) return;
    constexpr sampler smp(filter::linear, address::clamp_to_edge, coord::pixel);
    float4 acc = float4(0.0);
    for (int sy = 0; sy < 2; sy++) for (int sx = 0; sx < 2; sx++) {
        float2 p = float2(float(gid.x) + 0.25 + 0.5*float(sx), float(gid.y) + 0.25 + 0.5*float(sy));
        float bodyA = btex.sample(smp, p).r;
        if (bodyA < 0.002) { continue; }
        float3 col = bgcolor(p);
        float pm = ptex.sample(smp, p).r;
        if (pm > 0.0) {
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
            // reach = thickness * boost; boost>1 where the silhouette curvature
            // (or a small closed blob like the head) extends the ray travel
            float reach = hc * boosttex.sample(smp, p).r;
            float2 off = float2(coef*nx, coef*ny) / max(fabs(tz), 1e-3) * reach;
            // gather blur: cone width grows with deflection (checkerboard-calibrated)
            float sig = BLUR_S0 + BLUR_S1 * length(off);
            float3 disp = float3(0.0);
            const float2 taps[13] = {float2(0,0), float2(-1,0), float2(1,0), float2(0,-1), float2(0,1),
                float2(-0.7,-0.7), float2(0.7,-0.7), float2(-0.7,0.7), float2(0.7,0.7),
                float2(-0.5,0), float2(0.5,0), float2(0,-0.5), float2(0,0.5)};
            for (int t = 0; t < 13; t++) { disp += bgcolor(p + off + taps[t]*sig); }
            disp /= 13.0;
            float a = alphaCurve[clamp(int(p.y), 0, 1023)];
            float3 glass = disp*(1.0-a) + 255.0*a;
            col = mix(col, glass, pm);
        }
        acc += float4(col*bodyA, 255.0*bodyA);
    }
    outt.write(acc/4.0/255.0, gid);
}
"""
setbuf(stdout, nil)
print("step: creating device")
guard let dev = MTLCreateSystemDefaultDevice() else { print("NO METAL DEVICE"); exit(3) }
print("device: \(dev.name)")
var lib: MTLLibrary!
do { lib = try dev.makeLibrary(source: src, options: nil) }
catch { print("MSL ERROR: \(error)"); exit(2) }
guard let fn = lib.makeFunction(name: "render") else { print("NO FUNCTION"); exit(4) }
var pso: MTLComputePipelineState!
do { pso = try dev.makeComputePipelineState(function: fn) }
catch { print("PSO ERROR: \(error)"); exit(5) }
print("pipeline ok")
func texF32(_ vals: [Float]) -> MTLTexture {
    let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .r32Float, width: N, height: N, mipmapped: false)
    d.usage = [.shaderRead]; let t = dev.makeTexture(descriptor: d)!
    vals.withUnsafeBufferPointer { t.replace(region: MTLRegionMake2D(0,0,N,N), mipmapLevel: 0, withBytes: $0.baseAddress!, bytesPerRow: N*4) }
    return t
}
let h = texF32(loadF32(S + "/hfield.f32"))
// optional reach-boost map (defaults to 1.0 everywhere = classic law)
let boostVals = FileManager.default.fileExists(atPath: S + "/boost.f32")
    ? loadF32(S + "/boost.f32") : [Float](repeating: 1.0, count: N*N)
let boostTex = texF32(boostVals)
let pmv = loadU8(S + "/person.u8").map { Float($0)/255.0 }
let bav = loadU8(S + "/bodyA.u8").map { Float($0)/255.0 }
let p = texF32(pmv), b = texF32(bav)
let alpha = loadF32(S + "/alpha.f32")
let abuf = dev.makeBuffer(bytes: alpha, length: alpha.count*4)!
let od = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba32Float, width: N, height: N, mipmapped: false)
od.usage = [.shaderWrite, .shaderRead]
let ot = dev.makeTexture(descriptor: od)!
let q = dev.makeCommandQueue()!; let cb = q.makeCommandBuffer()!; let ce = cb.makeComputeCommandEncoder()!
ce.setComputePipelineState(pso)
ce.setTexture(h, index: 0); ce.setTexture(p, index: 1); ce.setTexture(b, index: 2); ce.setTexture(ot, index: 3); ce.setTexture(boostTex, index: 4)
ce.setBuffer(abuf, offset: 0, index: 0)
ce.dispatchThreads(MTLSize(width: N, height: N, depth: 1), threadsPerThreadgroup: MTLSize(width: 16, height: 16, depth: 1))
ce.endEncoding(); cb.commit(); cb.waitUntilCompleted()
var raw = [Float](repeating: 0, count: N*N*4)
ot.getBytes(&raw, bytesPerRow: N*16, from: MTLRegionMake2D(0,0,N,N), mipmapLevel: 0)
var px = [UInt8](repeating: 0, count: N*N*4)
for i in 0..<N*N {
    px[i*4+0] = UInt8(max(0, min(255, raw[i*4+0]*255.0)))
    px[i*4+1] = UInt8(max(0, min(255, raw[i*4+1]*255.0)))
    px[i*4+2] = UInt8(max(0, min(255, raw[i*4+2]*255.0)))
    px[i*4+3] = UInt8(max(0, min(255, raw[i*4+3]*255.0)))
}
let cs = CGColorSpace(name: CGColorSpace.sRGB)!
let ctx = CGContext(data: &px, width: N, height: N, bitsPerComponent: 8, bytesPerRow: N*4, space: cs, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
let img = ctx.makeImage()!
let dst = CGImageDestinationCreateWithURL(URL(fileURLWithPath: outPath) as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(dst, img, nil)
CGImageDestinationFinalize(dst)
print("wrote \(outPath)")
