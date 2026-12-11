# About This Computer

Open Computer → About This Computer. On narrow grids, open the top-left `>` menu, then Computer. Escape or Close returns to the desktop without changing the current document.

The panel contains:

- The package version, short Git revision, branch, development/production mode and an indicator for tracked local changes.
- A short description of the character desktop.
- The browser-reported operating system and browser version.
- The effective presentation backend: HTML or WebGL2.
- GitHub, which opens the repository home page. The bracketed revision itself opens the exact commit. Copy info includes the full revision and both links for reporting a problem. On very narrow grids the footer shows only Close; the revision link remains in the scrollable text, including when it wraps across lines.

Development reads Git metadata only when opening the panel. A later commit appears the next time it opens; no server restart is required. Production bundles embed the revision at build time, so deployed software reports its own revision. A source archive without Git still reports the package version and marks the revision unavailable. No GitHub API or network lookup is required for the information itself.

OS and browser details are best-effort browser reports. Frozen user-agent OS versions are not treated as the installed OS version. Where available, Client Hints supply a fuller browser version and a reported platform version; if denied or unavailable, the panel uses the OS family and available browser string. Windows platform versions are shown separately rather than guessing a Windows release. Browsers can limit these details, so this is not a hardware inventory. See [MDN: getHighEntropyValues](https://developer.mozilla.org/en-US/docs/Web/API/NavigatorUAData/getHighEntropyValues) and [Chrome: User-Agent Client Hints](https://developer.chrome.com/docs/privacy-security/user-agent-client-hints).

Focused checks:

```sh
npm test -- tests/system-info.test.js
BUFFER_TEST_URL=http://127.0.0.1:5184 npm run test:browser -- tests/about.browser.spec.js
```

The delayed development-metadata case targets the development server. The other cases also run against the production preview, built from the current revision.
