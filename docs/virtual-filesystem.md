# Virtual filesystem: research, behavior and implementation

Implemented on `codex/webgl-renderer`, in the separate `buffer.js-webgl` worktree. The original HTML checkout and its disk on port 5180 are unchanged. Both renderer choices in this branch share this filesystem and its character-grid interface.

## Research and decisions

The useful model is a small desktop document system: files have an identity, a name and a location; saving, moving, copying, deleting and recovering must agree on those concepts. A path-only editor and a snapshot written from a stale tab were the two largest risks in the previous implementation.

| Primary reference | What informed this implementation |
| --- | --- |
| [Apple: save and name a document](https://support.apple.com/guide/pages/save-and-name-a-document-tan95caaa4ff/mac) | A first save chooses a name and destination. Save As chooses another destination. New Folder belongs inside the save workflow. |
| [Apple: organize files in folders](https://support.apple.com/en-bh/guide/mac-help/mh26885/mac) | Separate copy, move and duplicate; navigate the folder hierarchy and keep naming conflicts explicit. This app intentionally offers no automatic folder merging. |
| [Apple: rename files, folders and disks](https://support.apple.com/en-kg/guide/mac-help/mchlp1144/mac) | Names identify entries within a folder; extensions affect which app opens a document. Renaming an existing extension gets a confirmation. |
| [Freedesktop Trash specification, project-hosted mirror](https://tagwerk19.pages.freedesktop.org/xdg-specs/trash-spec/trashspec-latest.html) | Recoverable deletion retains the original path and deletion time, keeps subtrees together, and uses distinct internal identities for identically named deleted items. No permanent deletion if a recoverable operation fails. This browser disk is not an on-disk XDG implementation. |
| [MDN: IndexedDB transactions](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction) | Read the latest state and apply the entire operation in one read/write transaction. Publish success only after completion; aborted writes leave the committed model unchanged. |
| [MDN: IndexedDB terminology](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Basic_Terminology) | IndexedDB is an origin-scoped database. Multiple tabs must transact against shared persistent state, rather than blindly saving their own older snapshots. |
| [MDN: storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) | Browser storage is not a backup guarantee. Surface quota errors, retain unsaved work, and provide import/export. |

These are interaction and data-integrity references, not claims of complete macOS or POSIX compatibility.

## Implemented behavior

| Area | Behavior |
| --- | --- |
| Fresh launches | New Code, Notebook, Draw and creative windows get an app-name + local creation-timestamp draft, without binding an older saved file. An existing Dock app restores its running window. Explicit Open and restored sessions retain their chosen document. |
| Desktop | A real directory, normally `/Home/Desktop`, drives desktop icons. Home/Projects/Examples/Pictures and Playroom are inspectable `.shortcut.json` files inside it. Regular files and folders placed there appear automatically. Shortcuts follow their targets by stable ID. |
| Save / Save As | One shared grid dialog with location, folder history, Up, quick places, filter, scrolling file list, filename and New Folder. Used by Code, Notebook, Draw, creative projects and Photo Booth. First save asks; subsequent saves target the bound file. Ctrl/Command+Shift+S opens Save As. |
| Open | File > Open file or Ctrl/Command+O browses the disk; creative Open filters project files. Double-click or keyboard selection + Enter opens an item. |
| New items | New Folder, Text File and JavaScript File in Files or the Desktop context menu; collisions open a warning with explicit choices. |
| Names | Case-sensitive, Unicode-preserving names. Files and folders share a namespace within each directory. New names reject slashes, backslashes, control characters, `.`/`..`, leading/trailing spaces and names over 255 UTF-8 bytes. Dotfiles are supported. Existing legacy names are retained. |
| Duplicate names | Cancel or Keep both. File-to-file replacement is explicit and retains the previous file in Trash. Replacing folders, replacing a different type, replacing an item with itself and implicit folder merges are blocked. A reviewed replacement checks both identity and revision again at commit time. |
| Duplicate | New identity and a ` copy` suffix, incremented if needed. Compound `.ascii.json` and `.piece.json` extensions remain intact. Keep both uses numeric suffixes. |
| Selection | Single selection, Shift range, Command/Ctrl additive selection, select all, arrow/page/Home/End navigation. On macOS use Command-click: Control-click opens the usual context menu. |
| Clipboard | Internal file clipboard with repeatable Copy and deferred Cut. Paste performs an atomic subtree operation and resolves names at the destination. References follow renamed items by identity. A failed paste keeps the clipboard. Cut items get a `~` marker. |
| Rename / move | Files Actions, context menu and File/Edit menus. Rename uses a name field; Move to chooses a destination folder. Root and the internal Trash are protected. Moving a folder into itself or its descendants is rejected. |
| Information | Kind, path, UTF-8 content size, recursive folder counts/size, creation and modification timestamps; deleted items also show their original path and deletion time. |
| Trash | Visible app in Launcher/Dock and place in Files. Ordinary desktop deletion moves whole subtrees here. Original names are displayed; separate internal identities allow duplicate deleted names. Later identical display names get a deletion-timestamp suffix without a prompt; original names remain in restore metadata. Contents are read-only until restored. |
| Restore | Return to the original location. If the parent is missing, choose another folder. Name conflicts use the same safe choices. Individual items inside deleted folders can also be restored. |
| Permanent deletion | Only explicit Delete permanently / Empty Trash confirmation in the UI. Terminal `rm` remains permanent; `emptytrash --yes` is explicit. These clear file history, so Undo cannot resurrect permanently deleted content. |
| File undo / redo | Separate from editor/drawing history; at most 20 operations and 8 MiB of history. Checks current affected contents/identities before applying. New edits clear redo. History is session-local; it is not a backup/version archive. |
| Browsing | Back/forward, parent navigation, arbitrary location field, quick places, filter, folder-first name/size/modified sorting, direction toggle and hidden-file control. Existing text-grid scrollbars provide wheel, track and thumb interactions. |
| App consistency | Open document paths, folder views, terminal directories, creative folder references and captured-photo paths follow moves. Dirty editors keep their text when a file changes elsewhere. A stale save opens the picker for review instead of overwriting silently. |
| Multiple tabs | IndexedDB transaction serialization preserves unrelated saves and concurrent appends. BroadcastChannel updates other tabs; focus/visibility refresh catches missed notifications. Dirty document saves carry expected identity/revision. |
| Imports / backups | Up to 32 local text files per import, at most 128,000 UTF-8 bytes each; the batch is atomic; name conflicts require a choice before import. The programmatic import API retains its explicit/default Keep both option. Complete JSON backups include identities, metadata and Trash. Accepts legacy version-1 and new version-2 backup envelopes. Restoring a disk is explicit and replaces the saved disk, while keeping open drafts. |
| Limits | 4,096 entries, 8 MiB of serialized UTF-8 disk data including metadata and Trash, 1,024-character ordinary paths. Internal Trash paths allow extra room for deleted trees. Browser quota can be lower than this budget. |
| Failure behavior | Failed writes/imports do not publish an uncommitted model or clear dirty state. Invalid backup data is rejected before replacement. A storage-opening failure offers a clearly marked temporary session without overwriting the inaccessible database. |
| Rendering | All visible controls, dialogs, menus, lists and information remain in the shared stage. Native inputs/file chooser are used only for invisible text input and explicit local import/export, as before. No second visible file-manager DOM interface. |

## Controls

In Files, when no text field is being edited:

- Ctrl/Command+C, X, V: file Copy, Cut, Paste.
- Ctrl/Command+D: Duplicate. Ctrl/Command+I: information.
- Ctrl/Command+A: select all in the current filtered listing.
- F2: rename. Delete/Backspace: Move to Trash (permanent-delete confirmation inside Trash).
- Ctrl/Command+Z: undo file operation; Shift+Z or Y: redo.
- Alt+Left/Right: history. Alt+Up: parent folder.

Text editing retains the browser text clipboard and IME; file shortcuts do not replace text-field shortcuts. Modal dialogs block underlying application shortcuts. Escape cancels. Tab/Shift+Tab reaches controls. Enter submits the active field or control. Tiny stages offer an enlargement message and Escape/Cancel rather than an inaccessible file picker.

Terminal additions: `ls [-a]`, `mkdir [-p]`, `stat PATH`, `trash PATH`, `restore TRASH_ITEM [FOLDER]`, `emptytrash --yes`. `ls` in Trash prints each internal item name alongside the original display name so commands can address duplicate deleted names. `cp`/`mv` do not overwrite implicitly. All commands remain browser-only.

If older tabs block the schema upgrade, close them and reload to retry persistent storage. A temporary-session warning means new work is in memory until exported or a persistent session is reopened.

## Architecture and public APIs

`computer/filesystem.js` remains the storage/model boundary; `computer/file-browser.js` owns file-management interactions and the shared picker. Applications call the shared document-saving service rather than implementing different path prompts.

Existing `read`, `write`, append, `writeBatch`, `mkdir`, `copy(from, to, move)`, `remove`, `stat`, `list`, `snapshot`, and `restore` remain available. `write` intentionally retains its explicit programmatic overwrite meaning; interactive save supplies safety options. `remove` remains permanent for existing shell/program callers.

```js
await fs.write('/Home/note.txt', 'Hello', { createOnly: true });
const entry = fs.stat('/Home/note.txt');
await fs.write('/Home/note.txt', 'Edited', {
  expectedId: entry.id, expectedVersion: entry.version,
});
await fs.transfer([{ id: entry.id }], '/Projects', { move: true });
await fs.duplicate('/Projects/note.txt');
const [deleted] = await fs.trash('/Projects/note.txt');
await fs.restoreTrash(deleted, { collision: 'keep-both' });
await fs.undo();
```

Additional APIs: `rename` (path or stable-ID input), `findById`, `info`, `displayPath`, `importFiles`, `deleteMany`, `emptyTrash`, `canUndo`, `canRedo`, `redo`, `refresh`, `usage`. `setRenderer` and cell drawing APIs are unchanged.

An entry contains a stable ID, type, creation/modification timestamps and revision; file entries contain content and its UTF-8 size. `stat` returns frozen records; snapshot returns independent copies. Subtree moves retain IDs; copies allocate new IDs. Replacement preserves the target's prior contents in Trash; the selected source remains a separate identity where appropriate.

Storage schema 3 reuses database `buffer-computer-v1` and its original `state/files` record. It migrates IDs/metadata in place, upgrading existing schema-1/2 stores. Desktop is bound by stable ID, so its path follows ancestor renames and undo. The hidden Trash uses `/.Trash`; if an old user item already has that name, a separate numbered internal folder is reserved. No user item is displaced. If a file already occupies `/Home/Desktop`, migration creates a separate numbered Desktop directory. An existing directory and its contents are reused. The designated Desktop and its ancestors cannot be deleted or sent to Trash; their contents remain ordinary files, and moving/renaming the directory is supported.

Transactions read the current stored snapshot, construct/validate a candidate synchronously, then write. Other tabs therefore cannot erase unrelated writes with an old snapshot. Observers run only after persistence succeeds. File undo records only the operation's own transaction delta, not unrelated changes discovered from another tab.

Folder listings and their sorting/filtering are cached by disk revision and query. Stable-ID lookup is indexed. No filesystem traversal, serialization, storage write or history allocation is added to an unchanged animation frame. Changes do validate and serialize the bounded disk snapshot; this version keeps the original single-record storage format rather than introducing an unrelated database rewrite. Large operations can still take noticeable main-thread time; no new performance speedup is claimed.

## Scope limits and follow-up options

This is an origin-local **text** disk, not access to the Mac filesystem. Port 5180 and port 5184 have separate browser storage. App login is not file encryption or OS-level authorization. Clearing site data or browser eviction can remove files; export a complete disk backup for important work.

Not implemented: binary blobs, real Unix permissions, ownership, hard/symbolic links (desktop shortcuts are ordinary JSON files, not filesystem symlinks), filesystem mounts, cross-device moves, automatic folder merging, content-indexed full-text search, drag/drop file relocation, persistent cross-session file undo, or cloud synchronization. These require separate semantics and UI rather than pretending to work. Existing text-app size limits still apply when opening content created programmatically that is larger than an editor can handle.

## Verification

See the final validation record below for exact checks. Dedicated regression coverage lives in `tests/filesystem.test.js` and `tests/filesystem.browser.spec.js`; directly affected existing Computer/creative cases were updated to use the shared picker and Actions menu. No renderer benchmarks or unrelated test suites are required for this feature.

### Validation record — 2026-12-03

Final UI revision: **b34e6ba** (filter prompt contrast only). The complete production interaction matrix used **632cd8b**. Core foundation: **83635a3**. Node 22.12.0 on this Mac; Chrome, Playwright WebKit and Firefox. WebKit is a compatibility check, not a native Safari qualification.

| Check | Result |
| --- | --- |
| Filesystem unit suite | 12 passed: migration, exact names, UTF-8, rollback/quota, concurrent writers/appends, stale revisions/destinations, clipboard trees, replacement recovery, Trash, undo/redo, backups/imports and shell commands. |
| Existing directly affected core/shell cases | 5 passed. |
| Production Chrome filesystem scenarios | 11 passed in 17.4 s. Includes Save/Open, New Folder, replacement/Keep both, closing-save cancellation, clipboard/history/info/Trash, multiple selection, two-tab stale saves, Draw/creative integration, HTML/WebGL presentation, compact/tiny stages, actual IndexedDB v1 migration, keyboard/permanent deletion and missing-parent recovery. |
| Existing Computer/creative Chrome integration cases | 8 distinct cases passed during scoped iteration: Save/Run/Terminal persistence; Files creation/import/export/rename; failed saves/Close; modal focus; moved editor paths; creative save/reload; Photo Booth captures; Launcher/Trash. Only failed cases were rerun after their fixes. |
| Playwright WebKit | 3 passed: named save/reload, two-tab conflict safety and IndexedDB v1 migration. |
| Firefox | The same 3 storage/input cases passed. |
| Build | Vite production build passed (87 modules). The normal production test launcher refused to start a duplicate preview because port 5186 already served this worktree. The complete 11-case matrix then ran against that existing production preview and its freshly built hashed assets. After that matrix, the final visual review changed only two filter-prompt colors to existing theme ink; that changed bundle was rebuilt and recaptured. No unchanged bundle was rebuilt. |
| Source/protected checkout | `git diff --check` passed; original HTML HEAD stayed `aa2289c8157cde6fbce7cf75c0fc0563af59a65e`, with its existing media changes untouched. Port 5184 remains the development app. |

Reproduce the focused checks:

```sh
npm test -- tests/filesystem.test.js
npm test -- tests/computer.test.js --grep 'virtual paths|storage failures|shell quoting|shell dispatches|program file batches'
BUFFER_TEST_URL=http://127.0.0.1:5184 npm run test:browser -- tests/filesystem.browser.spec.js
BUFFER_TEST_URL=http://127.0.0.1:5184 npm run test:browser -- tests/filesystem.browser.spec.js --project webkit --grep 'two tabs|v1 files|save anywhere'
BUFFER_TEST_URL=http://127.0.0.1:5184 npm run test:browser -- tests/filesystem.browser.spec.js --project firefox --grep 'two tabs|v1 files|save anywhere'
```

For production, build once with `npm run build`, then point the same exact browser spec at the running preview with `BUFFER_TEST_URL`. Alternatively use `npm run test:production -- tests/filesystem.browser.spec.js` when no other Vite preview for this worktree is already active. Do not rebuild an unchanged bundle for each check.

### Production UI captures

Synthetic documents in an isolated browser context, 1440 × 960 viewport, WebGL backend, existing default display treatment; motion/idle disabled for capture. These do not read or modify the user's browser disk.

![Files with folder navigation and a selected folder](images/filesystem/files.png)

![Save note with folder navigation, filename and New Folder](images/filesystem/save-dialog.png)

## Fresh documents, real Desktop and conflict follow-up — 2026-12-03

The old startup default bound Notebook to `note.txt` and Code to `/Projects/hello.js`. That was incorrect for a fresh launch. Both now start blank, with filenames such as `Notebook 2026-12-03 09-50-40-497.txt`; Draw and creative projects use their own app name and format extension. Opening several documents in the same millisecond still generates distinct names. New documents stay unsaved until Save; the name and first-save creation metadata use the draft's original creation time. Existing Dock windows and restored sessions retain their in-progress document. Explicit Open still opens the requested file.

Desktop icons now come from actual entries in `fs.desktopPath`, normally `/Home/Desktop`. The built-in navigation icons are real shortcut files inside that directory. New root folders do not automatically become desktop icons; put an item or shortcut inside Desktop to show it there. File clipboard actions, context menus, opening, Trash, restoration and icon positions use stable identities. The Desktop place is available in Files and in Save/Open. Overflow offers an Open Desktop control so all entries remain accessible.

Save/Save As now displays an explicit conflict popup above its picker; Cancel returns to naming/navigation. New File/Folder, rename and imports use the same reviewed conflict flow as move/paste/restore. Ordinary Save of the *same bound file* is an update and does not ask to replace itself. A different or stale file at the chosen location requires review. Duplicate deliberately generates a copy name; a new timestamp draft also chooses an unused suggestion before a save is requested. Neither operation overwrites an existing name.

### Native Trash verification

[Apple's `FileManager.trashItem` documentation](https://developer.apple.com/documentation/foundation/filemanager/trashitem(at:resultingitemurl:)) states that moving an item to Trash may change its actual name and that callers should use the returned URL.

I checked the API on **macOS 26.5.1** with three generated text files bearing the same unique basename in separate temporary folders. The first returned its original basename. The next two returned names with suffixes `09-43-46-904` and `09-43-46-907`. A second controlled run set the fixtures’ creation and modification dates to 2000-01-01; its later duplicate names still used the current trash-operation times `10-05-56-357` and `10-05-56-358`, rather than the original creation date. The fixture removed only its own three returned Trash URLs and its own temporary directory; it did not inspect or empty the user's Trash.

The app follows the collision policy, using a readable `(deleted YYYY-MM-DD HH-mm-ss-SSS)` suffix before the extension. A numeric suffix handles an identical timestamp. Original paths and names are independent of that display name, so Restore uses the original name and performs normal conflict checks at the destination. Existing duplicate Trash labels migrate once without changing file contents or identity. This is a local observation of the native file-manager API, not a claim that every Finder/macOS version uses one exact formatting algorithm.

### Follow-up commits and checks

- `137561d`: schema-3 Desktop model, shortcut files, Trash collision labels, creation metadata and reviewed conflict APIs.
- `6937821`: fresh document lifecycle, filesystem-backed Desktop UI, popup workflows and regression coverage.
- 17 filesystem unit cases pass, including five new migration, naming and conflict cases; five directly affected existing filesystem/shell cases pass.
- Scoped Chrome checks cover fresh launches, same-millisecond suggestions, Dock/reload preservation, named saves, popup cancellation/replacement, New/Rename/import collisions, actual Desktop clipboard/open/Trash/restore, moved Desktop/shortcut targets and schema-2 migration.
- The production and browser-compatibility results below record the final checks for this follow-up. The earlier validation table describes the previous revision and is retained as history.

Final follow-up runtime: **a5295ad**. A compatibility check at `6937821` found an epoch timestamp being passed into the bounded creative engine; **02d51b6** separates host file metadata from project data. The directly affected save/open case was rerun successfully in development and production, and a new creative-workspace reload case passes. `a5295ad` additionally preserves shortcut behavior and distinct interaction IDs through rename/copy, with its affected production case passing.

Final scoped results: **17 filesystem unit cases + 5 existing filesystem/shell cases**, **9 new production document/Desktop scenarios**, **1 directly affected existing production Draw/creative/HTML scenario**, and **2 Playwright WebKit save/schema-upgrade checks** pass. Six additional directly affected Chrome integration scenarios covered existing Save/Run, failed saves, terminal moves, a root-only disk, cross-tab conflicts and compact pickers. Builds were reused between checks; a changed bundle was rebuilt after the compatibility fix and the later shortcut fix. No unrelated suites or benchmarks ran.

```sh
npm test -- tests/filesystem.test.js
BUFFER_TEST_URL=http://127.0.0.1:5184 npm run test:browser -- tests/document-lifecycle.browser.spec.js
BUFFER_TEST_URL=http://127.0.0.1:5184 npm run test:browser -- tests/document-lifecycle.browser.spec.js --project webkit --grep 'first Save|schema v2'
```

Production captures from an isolated context, with the existing default display treatment. The capture harness waits for the next animation frame and requests a presentation repaint after its bulk fixture setup:

![Desktop directory and its actual files and shortcuts](images/filesystem/desktop-folder.png)

![Explicit filename conflict popup above Save As](images/filesystem/filename-conflict.png)
