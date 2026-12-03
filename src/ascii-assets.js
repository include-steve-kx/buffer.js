const cp437 =
  "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\xa0";
export function decodeAsciiFile(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (data.length > 300000)
    throw new Error("Choose an artwork file smaller than 300 KB.");
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return Array.from(data, (b) =>
      b < 128 ? String.fromCharCode(b) : cp437[b - 128],
    ).join("");
  }
}
export function parseAsciiAsset(
  text,
  { name = "Imported artwork", source = "", id = "imported-art" } = {},
) {
  const raw = String(text);
  if (raw.length > 200000) throw new Error("Artwork is too large.");
  const withoutEscapes = raw
    .replace(/\x1b\][^\x07]*(?:\x07|\x1b\\)/g, "")
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "");
  const lines = withoutEscapes
    .replace(/\r\n?/g, "\n")
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "")
    .split("\n")
    .map((line) => {
      let out = "";
      for (const c of line)
        out += c === "\t" ? " ".repeat(8 - (out.length % 8)) : c;
      return out.replace(/ +$/, "");
    });
  while (lines.length && !lines.at(-1).length) lines.pop();
  const width = Math.max(0, ...lines.map((l) => [...l].length)),
    height = lines.length;
  if (!width || !height || !lines.some((l) => l.trim()))
    throw new Error("Paste artwork with at least one visible character.");
  if (width > 512 || height > 256 || width * height > 60000)
    throw new Error("Artwork must fit within 512 × 256 and 60,000 cells.");
  if (
    lines.some((l) =>
      /[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7af\uf900-\ufaff\ufe10-\ufe6f\uff00-\uffef]|[\u{1f000}-\u{1ffff}]|\p{Mark}/u.test(
        l,
      ),
    )
  )
    throw new Error(
      "Use single-width characters; wide glyphs and combining marks are not supported.",
    );
  return {
    id,
    name: String(name).trim().slice(0, 60) || "Imported artwork",
    category: "Imported",
    art: lines.join("\n"),
    width,
    height,
    source: String(source).trim().slice(0, 500),
    author: "",
    imported: true,
    ansiStripped: raw !== withoutEscapes,
  };
}
