export function computerRedirect(requestUrl) {
  const url = new URL(requestUrl, 'http://localhost');
  url.pathname = new URL('./computer.html', url).pathname;
  if (!url.searchParams.has('app')) url.searchParams.set('app', 'playroom');
  return url.pathname + url.search + url.hash;
}

export const legacyPlayroomPage = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Open Computer</title><link rel="canonical" href="./computer.html">
<meta http-equiv="refresh" content="0;url=./computer.html?app=playroom">
<script>location.replace((${computerRedirect.toString()})(location.href));</script>
</head><body><a href="./computer.html?app=playroom">Open Computer</a></body></html>`;

export function legacyPlayroomRedirect() {
  let base = '/';
  const middleware = (request, response, next) => {
    if (new URL(request.url, 'http://localhost').pathname !== base + 'playroom.html') return next();
    response.writeHead(302, { Location: computerRedirect(request.url) });
    response.end();
  };
  return {
    name: 'legacy-playroom-redirect',
    configResolved(config) { base = new URL(config.base, 'http://localhost').pathname; },
    configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); },
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'playroom.html', source: legacyPlayroomPage }); },
  };
}
