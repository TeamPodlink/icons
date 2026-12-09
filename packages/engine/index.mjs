// refraction-engine — procedural Liquid Glass rendering (research layer).
// Recipes are keyed by bundle slug (see platforms/*/meta.json).

export { createLiquidRenderer, encodePng } from "./engine.mjs";

export const recipeSlugs = [
  "acastplus",
  "amazonmusic",
  "anghami",
  "antennapod",
  "anytimeplayer",
  "apple",
  "audacy",
  "audible",
  "audiomack",
  "bbcsounds",
  "buymeacoffee",
  "cashapp",
  "castamatic",
  "castbox",
  "castro",
  "claromusica",
  "curiocaster",
  "deezer",
  "discord",
  "disctopia",
  "downcast",
  "facebook",
  "fountain",
  "gaana",
  "globalplayer",
  "glow",
  "goodpods",
  "gpodder",
  "greatpods",
  "hark",
  "icatcher",
  "iheartradio",
  "ivoox",
  "jiosaavn",
  "kick",
  "kkbox",
  "kofi",
  "linkedin",
  "listennotes",
  "listnr",
  "memberful",
  "metacast",
  "mixcloud",
  "moonfm",
  "netflix",
  "neuecast",
  "nostr",
  "npr",
  "overcast",
  "parasocial",
  "patreon",
  "paypal",
  "peertube",
  "playapod",
  "playerfm",
  "pocketcasts",
  "podbean",
  "podcastaddict",
  "podcastapp",
  "podcastguru",
  "podcastindex",
  "podcastrepublic",
  "podcaststracker",
  "podchaser",
  "podengine",
  "podfriend",
  "podhome",
  "podimo",
  "podkicker",
  "podlink",
  "podlp",
  "podnews",
  "podstation",
  "podurama",
  "podverse",
  "radiothmanyah",
  "reddit",
  "rephonic",
  "rss",
  "rssradio",
  "rumble",
  "siriusxm",
  "snipd",
  "sodes",
  "sonnet",
  "soundcarrot",
  "soundcloud",
  "spotify",
  "spreaker",
  "subscribebyemail",
  "subscribeonandroid",
  "substack",
  "supercast",
  "supportingcast",
  "tidal",
  "tiktok",
  "truefans",
  "tunein",
  "tunestr",
  "twitch",
  "venmo",
  "wavlake",
  "whatsapp",
  "x",
  "yoto",
  "youtube",
  "youtubemusic",
  "zvuk",
];

export async function loadRecipe(slug) {
  if (!recipeSlugs.includes(slug))
    throw new Error(`No procedural recipe for bundle "${slug}"`);
  const mod = await import(`./recipes/${slug}.mjs`);
  return mod.recipe;
}

/** Render a recipe-backed bundle to a PNG data URI (memoized per slug). */
const rendererCache = new Map();
export async function renderBundleDataUri(slug, { size = 256 } = {}) {
  let renderer = rendererCache.get(slug);
  if (!renderer) {
    const { createLiquidRenderer } = await import("./engine.mjs");
    renderer = createLiquidRenderer(await loadRecipe(slug));
    rendererCache.set(slug, renderer);
  }
  return renderer.dataUri({ size });
}
