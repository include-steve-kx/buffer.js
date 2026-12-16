import { computeNotebook, clamp, makeMagnets } from "./models.js";
import { setCreativeWords } from "./simulation.js";
export function wordApp(v) {
  const { ctx, d, win, ui } = v;
  if (win.app === "living-notebook") {
    v.button("example", "Example", () => d.text = "coffee = 4\npeople = 3\ntotal = coffee * people\ntip = total * 0.2\nbill = total + tip");
    ctx.creative.common(v, { play: false }); const r = v.body({ interactive: false }), wide = r.width >= 50;
    const editor = { x: r.x, y: r.y, width: wide ? Math.floor(r.width * 0.6) : r.width, height: wide ? r.height : Math.max(3, Math.floor(r.height * 0.6)) };
    v.field("text", "Reactive notebook assignments", d.text, editor, text => d.text = text, { multiline: true, height: editor.height, code: true, max: 8000, tooltip: "One name = expression per line. Later lines can use earlier names. # starts a comment." });
    const { results, values } = computeNotebook(d.text), x = wide ? r.x + editor.width + 1 : r.x, y = wide ? r.y : r.y + editor.height + 1, w = wide ? r.width - editor.width - 1 : r.width;
    results.slice(0, Math.max(0, r.y + r.height - y)).forEach((s, i) => v.text(x, y + i, s, "foreground", !!s && !s.startsWith("!"), w));
    v.status(`${Object.keys(values).length} values  Recomputed in document order`);
  } else if (win.app === "cards") {
    const card = d.cards.find(c => c.id === d.selected) ?? d.cards[0]; d.selected = card.id;
    v.button("links", "Links", () => ctx.menu(card.links.map(id => d.cards.find(c => c.id === id)).filter(Boolean).map(c => ({ label: c.title, action: v.change(() => { d.back.push(card.id); d.back = d.back.slice(-32); d.selected = c.id; }) }))));
    v.button("back", "Back", () => { d.selected = d.back.pop() ?? card.id; }, { disabled: !d.back.length });
    v.button("card", "Card", () => ctx.menu([
      { label: "Add card", disabled: d.cards.length >= 32, action: v.change(() => { const id = Math.max(...d.cards.map(c => c.id)) + 1; d.cards.push({ id, title: "Card " + id, body: "Write here.", script: 'console.log("Card ' + id + '");', cells: {}, links: [card.id] }); card.links.push(id); d.back.push(card.id); d.selected = id; }) },
      { label: "Title", action: () => ctx.prompt("Card title", "Title", card.title, v.change(s => { card.title = s.slice(0, 80); })) },
      { label: "Link to", children: d.cards.filter(c => c !== card).map(c => ({ label: c.title, checked: card.links.includes(c.id), action: v.change(() => { if (card.links.includes(c.id)) card.links = card.links.filter(id => id !== c.id); else card.links.push(c.id); }) })) },
      { label: "Edit script", action: () => ctx.prompt("Card script", "JavaScript (bounded QuickJS)", card.script, v.change(s => { if (s.length > 4000) throw Error("Use up to 4 KB."); card.script = s; })) },
      { label: "Run script", action: () => ctx.creative.runScript(win, card.script) },
    ]));
    v.button("sketch", "Sketch", () => d.sketch = !d.sketch, { active: d.sketch, tooltip: "Switch between editing text and painting the card's retained drawing." });
    ctx.creative.common(v, { play: false }); const r = v.body({ interactive: d.sketch });
    v.cells(card.cells, 48, 20, { slot: "accent" });
    if (d.sketch) { v.text(r.x + 1, r.y, card.title, "foreground", true, r.width - 2); v.text(r.x + 1, r.y + 2, card.body.split("\n")[0], "foreground", false, r.width - 2); }
    else {
      v.text(r.x, r.y, card.title, "foreground", true, r.width);
      v.field("body", "Card text", card.body, { x: r.x, y: r.y + 2, width: r.width, height: Math.max(1, r.height - 3) }, text => card.body = text, { multiline: true, height: Math.max(1, r.height - 3), code: true, max: 4000 });
    }
    v.status(`${d.cards.length}/32 cards  ${card.links.length} links  ${d.sketch ? "Drag to draw" : "Edit card text"}`);
  } else if (win.app === "weather") {
    v.edit("words", "Words", "words", 1000, words => setCreativeWords(win.app, d, words));
    v.choices("mode", "Force", ["wind", "attract", "repel"], "mode");
    ctx.creative.common(v); v.body(); d.particles.forEach((p, i) => v.norm(p, p.text, i % 3 ? "foreground" : "accent", i % 4 === 0));
    v.status(`${d.mode}  ${d.particles.length} words  Move the pointer through the field`);
  } else if (win.app === "elastic") {
    v.edit("word", "Word", "word", 32, word => { d.points = Array.from(word, (_, i) => ({ x: 0.1 + i * 0.8 / Math.max(1, word.length), y: 0.5, vx: 0, vy: 0 })); });
    v.choices("stiffness", "Stiffness", [["Soft", 8], ["Medium", 18], ["Firm", 35]], "stiffness");
    ctx.creative.common(v); v.body();
    for (let i = 1; i < d.points.length; i++) v.line(d.points[i - 1], d.points[i], "-", "muted");
    d.points.forEach((p, i) => v.norm(p, d.word[i] || " ", "foreground", true));
    v.status(`spring ${d.stiffness}  Drag a letter and release`);
  } else if (win.app === "magnets") {
    v.edit("words", "Fragments", "words", 1000, words => setCreativeWords(win.app, d, words));
    v.button("add", "Magnet", () => ctx.prompt("New magnet", "Tag (matches word#tag)", "idea", v.change(s => { if (!/^[a-z0-9_-]{1,16}$/i.test(s)) throw Error("Use a tag of 1 to 16 letters, digits, _ or -."); if (d.magnets.length >= 6) throw Error("Use up to six magnets."); d.magnets.push({ tag: s, x: 0.5, y: 0.5 }); d.selected = d.magnets.length - 1; })));
    v.button("remove", "Remove", () => { d.magnets.splice(d.selected, 1); d.selected = 0; }, { disabled: !d.magnets.length });
    ctx.creative.common(v); v.body();
    for (const p of d.particles) v.norm(p, p.text, d.magnets.some(m => m.tag === p.tag) ? "foreground" : "muted", false);
    for (const m of d.magnets) v.norm(m, "[" + m.tag + "]", "foreground", true);
    v.status(`${d.particles.length} fragments  ${d.magnets.length}/6 magnets  Drag a tag`);
  }
}
