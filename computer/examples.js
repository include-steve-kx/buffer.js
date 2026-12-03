export const examples = {
  "hello.js": `console.log("Hello from your computer.");
console.log("Files, Code and Terminal share this folder.");
console.log("2 + 2 =", 2 + 2);
`,
  "particles.js": `const win = desktop.createWindow({
  title: "Particles", width: 54, height: 20
});
const ink = win.layer("particles");
let t = 0;
setInterval(() => {
  ink.clear();
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12 + t;
    const x = Math.round(25 + Math.cos(a) * (9 + 8 * Math.sin(t)));
    const y = Math.round(8 + Math.sin(a) * 6);
    ink.set(x, y, { c: "*", color: palette.accent });
  }
  ink.writeText(2, 1, "t = " + t.toFixed(2));
  t += 0.04;
}, 50);
`,
  "click.js": `const win = desktop.createWindow({ title: "Click me", width: 48, height: 16 });
const ink = win.layer("ink");
ink.writeText(3, 2, "Click anywhere inside this window.");
win.onPointerDown(({ x, y }) => {
  ink.set(x, y, { c: "@", color: palette.accent });
  ink.writeText(3, 4, "Last click: (" + x + ", " + y + ")   ");
});
`,
  "clock.js": `const win = desktop.createWindow({ title: "Clock", width: 40, height: 12 });
const ink = win.layer("clock");
function tick() {
  ink.clear();
  ink.writeText(6, 3, new Date().toLocaleTimeString(), {
    color: palette.ink, backgroundColor: palette.panel
  });
}
tick();
setInterval(tick, 1000);
`,
  "files.js": `const path = "/Projects/message.txt";
fs.writeFile(path, "Written by a JavaScript program.\\n");
console.log(fs.readFile(path));
console.log("Try: cat " + path);
`,
  "draw.js": `const win = desktop.createWindow({ title: "Character painter", width: 56, height: 20 });
const paper = win.layer("drawing");
paper.writeText(2, 1, "Click to draw. Edit the brush below and Run again.");
const brush = "#";
win.onPointerDown(({ x, y }) => {
  paper.set(x, y, { c: brush, color: palette.accent });
});
`,
};

export function seedFiles() {
  const entries = ["/", "/Home", "/Projects", "/Examples", "/Pictures"].map(path => [path, { type: "dir" }]);
  const file = (path, content) => entries.push([path, { type: "file", content, modified: Date.now() }]);
  file("/Home/Read me.txt", "Open Code to edit JavaScript, then Save and Run.\nTerminal uses the same files. Try:\n\n  ls /Examples\n  run /Examples/particles.js\n  cat /Projects/message.txt\n\nDouble-click folders. Click Dock apps to open or restore.\nDrag window titles; use [-] to minimize and [+] to maximize.\nAlt/Option + Enter toggles fullscreen.\nSettings controls the 15-second idle delay and 10-second countdown.\n");
  for (const [name, content] of Object.entries(examples)) file(`/Examples/${name}`, content);
  file("/Projects/hello.js", examples["hello.js"]);
  return entries;
}
