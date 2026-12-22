# Publishing the Computer

The public site is [buffer-os.stevekx.com](https://buffer-os.stevekx.com/). Its source lives on `main`. The root opens Computer with WebGL2 by default. The optional HTML backend remains available under View → Renderer and as an automatic fallback. CPU drawing APIs, app sessions and the virtual disk are shared between backends.

`/computer.html` remains a compatible Computer entry. Old `/playroom.html` bookmarks resolve to Computer, preserving unrelated query parameters and fragments. The in-desktop Playroom app remains available. Standalone `/playground`, `/playground.html`, `/classic` and `/classic.html` have been removed, including their entry points, old 3D dependencies and navigation. They return 404 instead of falling through to a second app.

## Custom domain: Cloudflare Workers Static Assets

`wrangler.jsonc` records the existing `ascii-computer` Worker, the primary `buffer-os.stevekx.com` custom domain, its legacy hostname and the asset directory. The internal Worker name stays unchanged to preserve its existing Workers Builds connection and credential. It publishes `dist/` at the domain root with a real 404 page, without SPA fallback. Both Computer entry pages declare the new primary URL as canonical. The Worker handles `/api/chat/*` using the `CHAT_DB` D1 binding and `CHAT_ROOM` Durable Object; other assets take the static delivery path. No server credential is bundled in the client. See [Chat architecture and local development](chat.md).

### Automatic publishing with Workers Builds

The existing `ascii-computer` Worker is connected to `include-steve-kx/buffer.js` through **Settings → Builds** in Cloudflare. The GitHub app is limited to this repository. Production settings are:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Root directory | `/` (repository root) |
| Node.js | `24`, also recorded in `.nvmrc` |
| Build command | `npm ci && npm run build` |
| Deploy command | `npx wrangler@4.172.1 deploy --config wrangler.jsonc` |
| Preview builds | Disabled |

Each push to `main` builds and deploys the root-domain site through Cloudflare. The build uses `/` as its asset base; do not copy the Pages mirror's `--base=/buffer.js/` option. Cloudflare holds the build/deployment credential; it is not committed to this repository or installed as a GitHub Actions secret. The existing GitHub Pages workflow remains independent.

The named `ascii-computer Workers Builds` credential retains Workers Scripts edit and Account Settings read for the owning account, User Details/Memberships read, and Workers Routes edit/Zone read limited to `stevekx.com`. Unrelated storage, database, AI, email and other service permissions were removed from Cloudflare's generated default. Review the token's scope if future Worker bindings require additional services.

Build commands, branch triggers, credentials and build variables are managed in Workers Builds, not in `wrangler.jsonc`. That file continues to define the Worker, static assets and custom domain. See [Cloudflare's connection guide](https://developers.cloudflare.com/workers/ci-cd/builds/) and [build settings](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/).

After changing deployment settings, push a normal commit and check its Cloudflare build and active deployment. Then compare Computer → About This Computer → Revision with the pushed SHA. A successful local build alone does not verify automatic publishing.

### Manual recovery

Automatic publishing is the normal path. If needed, a clean checkout of the accepted `main` revision can still be published with Node.js 24 and a Cloudflare login authorized for this worker:

```sh
npm ci
npm run build
# Check this same output before publishing it:
npm exec playwright -- test --config=playwright.production.config.js --project=chrome tests/pages.browser.spec.js
npx wrangler@4.172.1 deploy --config wrangler.jsonc
```

The generated About panel records the exact source revision, branch and tracked dirty state. Publish clean output so it can be matched to GitHub.

## Moving existing browser files to the new hostname

The previous [ascii-computer.stevekx.com](https://ascii-computer.stevekx.com/) address remains an accessible alias of the same Worker. It deliberately does not redirect existing visitors away from their browser-local data. Public project, documentation and GitHub website links use `buffer-os.stevekx.com`.

Browser storage is isolated by origin: a new hostname cannot automatically read the old hostname's virtual disk, account, preferences or unfinished windows. To transfer files, open the old address, save unfinished documents, then use Computer → Export virtual disk. Open the new address and use Computer → Restore virtual disk. Account and appearance preferences can be configured separately on the new origin. Nothing on the old origin is erased.

## GitHub Pages mirror

`.github/workflows/deploy-pages.yml` builds and publishes accepted pushes to `main` at [the Pages mirror](https://include-steve-kx.github.io/buffer.js/). Feature branches do not deploy. The workflow checks redirects, runs `npm ci`, builds with `--base=/buffer.js/`, uploads only `dist/`, and deploys through the `github-pages` environment. Action versions are pinned. Repository Settings → Pages uses GitHub Actions; its deployment environment must permit `main`.

The mirror requires the `/buffer.js/` asset prefix. Fonts, cursor assets, workers, WASM and compatibility links use the configured base. The custom domain instead uses `/`. Chat on the mirror uses the primary custom-domain API and its allowed-origin policy; GitHub Pages does not host the database or WebSocket service.

## Verify the release

The focused production spec checks the root's actual WebGL presentation, font and cursor loads, QuickJS worker/WASM execution, revision metadata, saved sessions, legacy redirects and removal of old demos. It uses isolated browser storage:

```sh
BUFFER_TEST_URL=https://buffer-os.stevekx.com/ npm run test:browser -- tests/pages.browser.spec.js
```

Sign in as admin with Enter; the default local account has no password. Computer → About This Computer identifies the effective renderer and revision. This login and all virtual files/preferences are local to the browser. Updating the site preserves storage on the same origin. Localhost, the custom domain and the Pages mirror have separate storage; Export/Restore virtual disk transfers files. Camera, clipboard, radio and audio retain their browser permissions and remote-service requirements.
