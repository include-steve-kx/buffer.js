import { displayDefaults } from "./display-model.js";

// Captured from the live Playroom. Bump only for an explicitly requested reset.
export const preferencesRevision = "playroom-2026-12-01";
export const menuPaddingPx = 4;
export const preferenceDefaults = Object.freeze({
  theme: "blue", font: "ibm-plex-mono", characterSize: 16, fontWeight: 300,
  motion: true, minimize: "genie", idleEnabled: true,
  idleSeconds: 15, countdownSeconds: 10, display: displayDefaults,
});
export function defaultPreferences() {
  return { ...preferenceDefaults, display: { ...displayDefaults } };
}
// Only automatic session restore migrates preferences. Authored documents,
// virtual files, camera positions and explicit project imports stay intact.
export function upgradePreferences(saved, page) {
  if (!saved || typeof saved !== "object" || saved.preferencesRevision === preferencesRevision) return saved;
  if (page === "computer") return { ...saved, preferencesRevision, settings: defaultPreferences() };
  const { theme, font, characterSize, fontWeight, display } = defaultPreferences();
  return { ...saved, preferencesRevision, state: { ...saved.state, theme, font, characterSize, fontWeight, display } };
}
