import test from "node:test";
import assert from "node:assert/strict";
import { wrapHelp, helpLayout } from "../src/help.js";
import { appHelp, interfaceHelp } from "../computer/help.js";
import { appIcons } from "../computer/icons.js";
import { workspaceHelp, helpPanels } from "../playground/help-topics.js";
import { GridTooltips, tooltipFor } from "../playground/tooltips.js";

test("help wraps paragraphs and long words without dropping text or blank lines", () => {
  assert.deepEqual(wrapHelp("A short line\n\n123456789\r\nEnd", 5), ["A", "short", "line", "", "12345", "6789", "End"]);
  assert.deepEqual(wrapHelp("AB", 0), ["A", "B"]);
});
test("help reflows, clamps scrolling and exposes the final lines on small grids", () => {
  const text = Array.from({ length: 90 }, (_, i) => "Line " + i).join("\n");
  for (const cols of [14, 25, 27, 60, 150]) for (const rows of [8, 12, 26, 45]) {
    const r = helpLayout(text, cols, rows, Infinity);
    assert.ok(r.x >= 0 && r.x + r.width <= cols && r.y >= 1 && r.y + r.height <= rows);
    assert.equal(r.scroll + r.bodyHeight, r.lines.length); assert.match(r.lines.at(-1), /89$/);
    assert.ok(r.lines.every(l => l.length <= r.width - 4));
    assert.equal(helpLayout(text, cols, rows, -100).scroll, 0); assert.equal(helpLayout(text, cols, rows, NaN).scroll, 0);
  }
  assert.equal(helpLayout(text, 13, 30), null); assert.equal(helpLayout(text, 30, 7), null);
});
test("every registered app and program has its own purpose and controls", () => {
  const apps = Object.keys(appIcons).map(id => ({ id, name: id, description: "Purpose: " + id }));
  for (const app of apps) {
    const doc = appHelp({ app: app.id }, apps);
    assert.equal(doc.id, app.id); assert.equal(doc.title, app.name); assert.ok(doc.text.startsWith(app.description)); assert.match(doc.text, /Controls\n\S/);
  }
  assert.equal(appHelp({ app: "program" }, apps).id, "program");
  assert.equal(interfaceHelp().title, "Computer");
  assert.match(interfaceHelp().text, /Playroom.*editable character experiments/);
});
test("workspace help follows the current mode and explains every supported panel", () => {
  assert.match(workspaceHelp({ mode: "automata" }).text, /generation/);
  assert.match(workspaceHelp({ mode: "effects" }).text, /software 3D/);
  for (const panel of helpPanels) { const doc = workspaceHelp({ mode: "effects" }, panel.id); assert.equal(doc.id, panel.id); assert.equal(doc.title, panel.title); assert.ok(doc.text.length > 100); }
});
test("hover help belongs to explicit buttons and never to canvases, editors or handles", () => {
  const button = { id: "button", tooltip: "Button help", tooltipAnchor: "button" };
  assert.equal(tooltipFor(button), "Button help"); assert.equal(tooltipFor({ ...button, disabled: true }), "Button help");
  assert.equal(tooltipFor({ id: "canvas", tooltip: "Large canvas help", action() {} }), null);
  for (const field of ["viewport", "drawing", "graph", "creative", "program", "input", "dragWindow", "resizeWindow"]) assert.equal(tooltipFor({ ...button, [field]: {} }), null, field);
  let current = button; const tips = new GridTooltips(10), ui = { hit: () => current };
  tips.update(ui, { x: 1, y: 1 }, 0); tips.update(ui, { x: 1, y: 1 }, 11); assert.equal(tips.visible, true);
  current = { ...button, id: "canvas", viewport: {} }; tips.update(ui, { x: 1, y: 1 }, 12);
  assert.equal(tips.visible, false); assert.equal(tips.current, null);
  tips.update(ui, { x: 1, y: 1 }, 1000); assert.equal(tips.visible, false);
});
