import { terminalFonts } from "./terminal-fonts.js";

export const fontWeights = Object.freeze({ 100: "Thin", 200: "Extra light", 300: "Light", 400: "Regular", 500: "Medium", 600: "Semi bold", 700: "Bold", 800: "Extra bold", 900: "Black" });
const weights = Object.freeze([100, 200, 300, 400, 500, 600, 700]);
const faces = (directory, prefix, suffix = ".woff2") => Object.fromEntries(["Thin", "ExtraLight", "Light", "Regular", "Medium", "SemiBold", "Bold"].map((name, i) => [(i + 1) * 100, `${directory}/${prefix}${name}${suffix}`]));
export const fonts = Object.freeze([
  { id: "ibm-plex-mono", name: "IBM Plex Mono", family: "IBM Plex Mono", weights, defaultWeight: 300, lineRatio: 17 / 13,
    files: faces("ibm-plex-mono", "IBMPlexMono-"), supplement: { family: "Buffer Plex Symbols", files: faces("symbols", "Plex-") }, note: "The original interface font." },
  { id: "iosevka-fixed", name: "Iosevka Fixed", family: "Buffer Fixed", weights, defaultWeight: 300, lineRatio: 1.25,
    files: faces("iosevka-fixed", "BufferFixed-"), note: "A narrow terminal face. Fits more cells at the same size." },
  { id: "turret-road", name: "Turret Road", family: "Buffer Road Grid", weights: Object.freeze([200, 300, 400, 500, 700, 800]), defaultWeight: 300, lineRatio: 1.25,
    files: Object.fromEntries([[200,"ExtraLight"],[300,"Light"],[400,"Regular"],[500,"Medium"],[700,"Bold"],[800,"ExtraBold"]].map(([w, name]) => [w, `turret-road/BufferRoadGrid-${name}.woff2`])),
    supplement: { family: "Buffer Road Symbols", files: Object.fromEntries([[200,"ExtraLight"],[300,"Light"],[400,"Regular"],[500,"Medium"],[700,"Bold"],[800,"ExtraBold"]].map(([w,name]) => [w, `symbols/Road-${name}.woff2`])) },
    note: "Futuristic lettering adapted to fixed cells. Light is the default weight." },
  ...terminalFonts,
].map(font => Object.freeze({ ...font, weights: Object.freeze([...font.weights]), files: Object.freeze(font.files), supplement: font.supplement && Object.freeze({ ...font.supplement, files: Object.freeze(font.supplement.files) }) })));
export const defaultTypography = Object.freeze({ font: "ibm-plex-mono", size: 18, weight: 400 });
export const fontById = id => fonts.find(font => font.id === id);
// Printable ASCII, CP437 artwork, and the interface's additional symbols.
export const terminalGlyphs = [...new Set(Array.from({ length: 95 }, (_, i) => String.fromCharCode(i + 32)).join("") +
  "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ " +
  "–—…×Ⅱ↗−▖▗▘▙▚▛▜▝▞▟▸▾▴▹◢◣←→↑↓▲▼►◄")].join("");

export function resolveTypography(patch = {}, current = defaultTypography) {
  if (!patch || typeof patch !== "object") throw Error("Choose a font, size and weight.");
  const font = fontById(patch.font ?? current.font);
  if (!font) throw Error("Unknown font. Choose a bundled font.");
  const size = patch.size ?? current.size, weight = patch.weight ?? (font.weights.includes(current.weight) ? current.weight : font.defaultWeight);
  if (!Number.isInteger(size) || size < 10 || size > 24) throw Error("Character size must be from 10 to 24 pixels.");
  if (!font.weights.includes(weight)) throw Error(`${font.name} supports ${font.weights.map(w => fontWeights[w]).join(", ")} weight${font.weights.length === 1 ? "" : "s"}.`);
  return { font: font.id, size, weight };
}

export function restoredTypography(value = {}) {
  if (value.font === "ibm-vga") return resolveTypography({ font: "turret-road", size: Number.isInteger(value.characterSize) && value.characterSize >= 10 && value.characterSize <= 24 ? value.characterSize : defaultTypography.size, weight: 300 });
  const font = fontById(value.font) ?? fontById(defaultTypography.font);
  return resolveTypography({ font: font.id, size: Number.isInteger(value.characterSize) && value.characterSize >= 10 && value.characterSize <= 24 ? value.characterSize : defaultTypography.size,
    weight: font.weights.includes(value.fontWeight) ? value.fontWeight : font.id === defaultTypography.font ? defaultTypography.weight : font.defaultWeight });
}
