export async function scrollbarPoint(page, owner, part = "thumb", axis = "y", explicitId = null) {
  // Font/layout observers and the lens commit on animation frames. Derive
  // native-input coordinates only after that layout has reached the screen.
  await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await (window.bufferComputer ?? window.bufferDesktop).screen.display.ready;
    await new Promise(requestAnimationFrame);
  });
  return page.evaluate(({ owner, part, axis, explicitId }) => {
    const c = window.bufferComputer ?? window.bufferDesktop; c.render();
    const bars = c.ui.regions.filter(r => r.scrollbar?.model.axis === axis && (!owner || r.win?.id === owner || r.window?.id === owner));
    const r = explicitId ? c.ui.regions.find(r => r.id === explicitId) : bars.find(r => !r.scrollbar.pane.parent) ?? bars[0];
    if (!r?.scrollbar) throw Error("Missing scrollbar: " + (explicitId ?? owner));
    const b = r.scrollbar, g = b.geometry;
    const coordinate = ({ increase: g.length - .5, decrease: .5, thumb: g.start + g.thumb / 2,
      before: Math.max(g.arrow + .1, g.start - .5), after: Math.min(g.length - g.arrow - .1, g.start + g.thumb + .5), end: g.length + g.thumb + 2 })[part];
    const x = r.x + b.originX + (axis === "x" ? coordinate : r.width / 2), y = r.y + b.originY + (axis === "y" ? coordinate : r.height / 2);
    return { ...c.screen.client(x, y), id: r.id, value: r.current, max: r.max, viewport: b.model.viewport, geometry: g };
  }, { owner, part, axis, explicitId });
}
export async function clickScrollbar(page, owner, part, axis = "y", id = null) {
  const p = await scrollbarPoint(page, owner, part, axis, id); await page.mouse.click(p.x, p.y);
  await page.evaluate(async () => { await new Promise(requestAnimationFrame); (window.bufferComputer ?? window.bufferDesktop).render(); }); return p;
}
export async function focusScrollbar(page, owner, axis = "y", id = null) {
  return clickScrollbar(page, owner, "thumb", axis, id);
}
export async function revealScrollControl(page, owner, controlId) {
  const bar = await focusScrollbar(page, owner); await page.keyboard.press("Home");
  for (let i = 0; i <= bar.max; i++) {
    const visible = await page.evaluate(controlId => {
      const c = window.bufferComputer ?? window.bufferDesktop; c.render();
      return c.ui.controls().some(r => r.id === controlId);
    }, controlId);
    if (visible) return;
    await page.keyboard.press("ArrowDown");
  }
  throw Error("Control not reachable by scrolling: " + controlId);
}
