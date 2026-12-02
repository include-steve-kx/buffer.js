export const computerSessionKey = 'buffer-computer-session-v2';
export const previousComputerSessionKey = 'buffer-computer-session-v1';
export const previousPlayroomSessionKey = 'buffer-playroom-session-v1';
export const restoredWindowLimit = 36;

function read(storage, key) {
  try {
    const value = JSON.parse(storage.getItem(key));
    return value?.version === 1 && !Array.isArray(value) ? value : undefined;
  } catch { return undefined; }
}

// The two old records remain untouched as backups. A successful save to the
// unified key makes this migration one-time, without resetting preferences.
export function loadComputerSession(storage, preferPlayroom = false) {
  const unified = read(storage, computerSessionKey);
  if (unified) return { stored: unified, migrated: false };
  const computer = read(storage, previousComputerSessionKey);
  const playroom = read(storage, previousPlayroomSessionKey);
  const primary = (preferPlayroom ? playroom : computer) ?? computer ?? playroom;
  if (!primary) return { stored: undefined, migrated: false };
  const secondary = primary === computer ? playroom : computer;
  const windows = Array.isArray(primary.windows) ? [...primary.windows] : [];
  const identity = window => JSON.stringify([window?.app, window?.title, window?.data]);
  const seen = new Set(windows.map(identity));
  for (const window of Array.isArray(secondary?.windows) ? secondary.windows : []) {
    const key = identity(window);
    if (!seen.has(key)) { windows.push(window); seen.add(key); }
  }
  const folders = new Map(Array.isArray(secondary?.folders) ? secondary.folders.filter(Array.isArray) : []);
  for (const entry of Array.isArray(primary.folders) ? primary.folders : []) if (Array.isArray(entry)) folders.set(entry[0], entry[1]);
  return { migrated: true, stored: { ...primary,
    windows, folders: [...folders],
    pieces: { ...secondary?.pieces, ...primary.pieces },
  } };
}
