import { displayDefaults, bloomMethods } from '../src/display-model.js';
export function displayEffectItems(settings, apply, status = '') {
  const choose = (key, values, unit = '') => values.map(n => ({ label: unit === '%' ? Math.round(n * 100) + '%' : n + unit, checked: settings[key] === n, action: () => apply({ [key]: n }) }));
  const effect = (label, toggle, strength, pitch) => ({ label, checked: settings[toggle], children: [
    { label: 'Enabled', checked: settings[toggle], action: () => apply({ [toggle]: !settings[toggle] }) },
    { label: 'Strength', children: choose(strength, strength === 'fisheyeStrength' ? [0.08, 0.12, 0.18, 0.25, 0.35] : [0, 0.08, 0.12, 0.14, 0.18, 0.3, 0.45, 0.65], '%') },
    ...(pitch ? [{ label: 'Pitch (framebuffer px)', children: choose(pitch, [2, 3, 4, 5, 6, 8, 12, 16], ' px') }] : []),
  ] });
  return [
    { label: 'Display effects enabled', checked: settings.enabled, action: () => apply({ enabled: !settings.enabled }) },
    { separator: true },
    effect('LED texture', 'led', 'ledStrength', 'ledPitch'),
    effect('Scan lines', 'scanlines', 'scanlineStrength', 'scanlinePitch'),
    { label: 'Bloom', checked: settings.bloom, tooltip: 'A soft glow around bright characters and surfaces. Picking stays aligned.', children: [
      { label: 'Enabled', checked: settings.bloom, action: () => apply({ bloom: !settings.bloom }) },
      ...(/^(GPU|Cell|SVG input) Bloom unavailable/.test(status) ? [{ label: 'SVG fallback active', disabled: true, tooltip: 'The selected method is unavailable. SVG keeps the display usable.' }] : []),
      { label: 'Method', children: bloomMethods.map(method => ({ label: method.name, tooltip: method.note, checked: settings.bloomMethod === method.id, action: () => apply({ bloomMethod: method.id }) })) },
      { label: 'Glow resolution', disabled: !settings.bloomMethod.startsWith('gpu-'), tooltip: 'GPU modes only. Sharp text keeps full display resolution.', children: [
        { label: 'Half', checked: settings.bloomScale === 0.5, action: () => apply({ bloomScale: 0.5 }) },
        { label: 'Quarter', checked: settings.bloomScale === 0.25, action: () => apply({ bloomScale: 0.25 }) },
      ] },
      { label: 'Strength', children: choose('bloomStrength', [0, 0.15, 0.25, 0.35, 0.5, 0.75, 1, 1.5], '%') },
      { label: 'Spread (framebuffer px)', children: choose('bloomRadius', [1, 2, 3, 4, 6, 8, 12, 16], ' px') },
      { label: 'Brightness threshold', disabled: settings.bloomMethod === 'svg-glow', tooltip: 'Only pixels brighter than this level contribute. SVG soft glow has no threshold.', children: choose('bloomThreshold', [0, 0.25, 0.5, 0.65, 0.75, 0.85, 0.95, 1], '%') },
    ] },
    effect('Vignette', 'vignette', 'vignetteStrength'),
    { ...effect('Fisheye', 'fisheye', 'fisheyeStrength'), tooltip: 'Warps the character display. Pointer picking follows the same map; the outer edge stays reachable.' },
    { separator: true },
    { label: 'Reset display effects', action: () => apply({ ...displayDefaults }) },
  ];
}
