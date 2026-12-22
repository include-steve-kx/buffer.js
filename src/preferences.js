import { displayDefaults } from "./display-model.js";
import { defaultTypography } from "./fonts.js";

// Promoted from the user's live 127.0.0.1:5180 Computer profile. Bump only
// when an explicitly requested promotion should replace old saved preferences.
export const preferencesRevision = "computer-local-profile-v2";
export const idleDefaultsRevision = "computer-idle-60s-v1";
export const menuPaddingPx = 4;
export const preferenceDefaults = Object.freeze({
  theme: "blue", font: defaultTypography.font, characterSize: defaultTypography.size, fontWeight: defaultTypography.weight,
  motion: true, minimize: "genie", idleEnabled: true,
  idleSeconds: 60, countdownSeconds: 10, display: displayDefaults,
});
export function defaultPreferences() {
  return { ...preferenceDefaults, display: { ...displayDefaults } };
}
// A narrow, one-time default change; do not reset fonts, display treatment,
// documents or intentionally different idle delays through profile promotion.
export function upgradeIdleDefaults(saved) {
  if (saved?.version !== 1 || saved.idleDefaultsRevision === idleDefaultsRevision) return saved;
  const promoted = saved.settings?.idleSeconds === 15;
  return { ...saved, idleDefaultsRevision,
    settings: promoted ? { ...saved.settings, idleSeconds: 60 } : saved.settings,
    windows: promoted && Array.isArray(saved.windows) ? saved.windows.map(win =>
      win.app === 'settings' && String(win.data?.idleSeconds) === '15'
        ? { ...win, data: { ...win.data, idleSeconds: '60' } } : win) : saved.windows,
  };
}
// Only automatic session restore migrates preferences. Authored documents,
// virtual files, camera positions and explicit project imports stay intact.
export function upgradePreferences(saved, page) {
  if (!saved || typeof saved !== "object" || saved.preferencesRevision === preferencesRevision) return saved;
  if (page === "computer") return { ...saved, preferencesRevision, settings: defaultPreferences() };
  const { theme, font, characterSize, fontWeight, display } = defaultPreferences();
  return { ...saved, preferencesRevision, state: { ...saved.state, theme, font, characterSize, fontWeight, display } };
}
