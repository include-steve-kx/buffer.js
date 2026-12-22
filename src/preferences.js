import { displayDefaults } from "./display-model.js";
import { defaultTypography } from "./fonts.js";

// Promoted from the user's live 127.0.0.1:5180 Computer profile. Bump only
// when an explicitly requested promotion should replace old saved preferences.
export const preferencesRevision = "computer-local-profile-v2";
export const menuPaddingPx = 4;
export const preferenceDefaults = Object.freeze({
  theme: "blue", font: defaultTypography.font, characterSize: defaultTypography.size, fontWeight: defaultTypography.weight,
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
