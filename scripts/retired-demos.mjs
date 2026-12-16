// Match production's static 404 behavior instead of Vite's SPA fallback.
export const isRetiredDemo = pathname => /\/(?:playground|classic)(?:\.html|\/.*)?\/?$/.test(pathname);
export function retiredDemos() {
  const middleware = (request, response, next) => {
    if (!isRetiredDemo(new URL(request.url, 'http://localhost').pathname)) return next();
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('This demo has been retired. Open the Computer at the site root.');
  };
  return {
    name: 'retired-demos',
    configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); },
  };
}
