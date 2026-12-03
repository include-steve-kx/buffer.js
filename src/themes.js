export const themes = {
  blue: {
    name: "Blue / white",
    background: "#10167d",
    foreground: "#c9cbd0",
    muted: "#969fcf",
    accent: "#fff18d",
    panel: "#bfc3cc",
    ink: "#141c47",
    selected: "#233ca5",
    trail: "#6068aa",
    live: "#f9f4cb",
  },
  orchid: {
    name: "Purple",
    background: "#2D216B",
    foreground: "#C8BEFF",
    muted: "#A89BD8",
    accent: "#F2E8FF",
    panel: "#BAAFF1",
    ink: "#21164F",
    selected: "#44308E",
    trail: "#867ADF",
    live: "#F5EFFF",
  },
  phosphor: {
    name: "Black / green",
    background: "#07130c",
    foreground: "#9be9a8",
    muted: "#61966c",
    accent: "#d9f9b1",
    panel: "#a5c9a3",
    ink: "#0c2416",
    selected: "#1e5333",
    trail: "#3e704c",
    live: "#b4f5a9",
  },
  amber: {
    name: "Amber monitor",
    background: "#211509",
    foreground: "#ffd08c",
    muted: "#b18d5d",
    accent: "#fff1ca",
    panel: "#d8bc8e",
    ink: "#33220e",
    selected: "#745325",
    trail: "#8a6338",
    live: "#ffe1a9",
  },
  paper: {
    name: "Paper terminal",
    background: "#e5e3d5",
    foreground: "#242b30",
    muted: "#65706f",
    accent: "#902947",
    panel: "#f1efe5",
    ink: "#242b30",
    selected: "#365d5b",
    trail: "#a8b2a3",
    live: "#1d4b48",
  },
};
export function applyTheme(element, name) {
  const theme = themes[name];
  if (!theme) throw new Error("Unknown theme.");
  for (const [key, value] of Object.entries(theme))
    if (key !== "name") element.style.setProperty(`--${key}`, value);
  element.dataset.theme = name;
  return theme;
}
