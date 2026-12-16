import { navigationHelp, scrollbarHelp } from "../src/help.js";
const windowHelp = "Windows\nDrag a title to move its window. Drag any edge or corner to resize; the cursor shows the direction. The top and bottom resize areas run along the outer border, leaving title and footer controls clickable. Click a window to activate it; inactive windows do not show hover highlights.";

const panels = {
  sprites: ["Sprites", "Browse the sprite library, filter by name or category and click a sprite to select it. Click the world with Stamp to place it. R rotates the next stamp; F mirrors it. Scroll to browse the full library."],
  layers: ["Layers", "Choose the layer to draw into. Toggle visibility to hide or show its characters. Layers above others cover the same cells. Clear drawing affects the authored drawing layer; undo restores it."],
  rule: ["Rule / RLE", "Choose a cellular rule or paste a supported RLE pattern. Load places the pattern in Automata mode. The existing rule determines how live cells change at each generation."],
  text: ["Insert text", "Enter text, choose its grid position and insert it into the drawing. The Text tool also lets you click a cell and type directly; Enter starts a new line and Escape stops typing."],
  "art-import": ["Import ASCII artwork", "Paste ASCII artwork, choose a name and import it as a stamp. Search opens the linked archive. Choose the stamp, then click the world to place it. R rotates and F mirrors the next placement."],
  machines: ["Machines and circuits", "Choose a prepared cellular machine or circuit, then place it in the world. Run/Pause controls simulation; Step advances one generation. Clear machines & circuits removes their cells, including cells outside the view. Linked sources describe larger constructions."],
  display: ["Display settings", "Choose a font, actual character size and an available weight, or adjust the LED texture, scanlines, vignette and fisheye. Font and size change the number of stage cells; world zoom and authored content stay the same. Turret Road uses a fixed-cell adaptation with Light as its default weight. Reset typography returns to IBM Plex Mono Light at 16px. A selected font replaces the current one after loading; menus and picking update with it."],
  code: ["Drawing API", "Place characters with buffer.set(x, y, character, color), then buffer.draw(). A layer can writeText, place a sprite and clear individual cells. The Drawing API window shows examples; window.bufferDesktop exposes the running playground."],
};
export const helpPanels = Object.entries(panels).map(([id, [title]]) => ({ id, title }));
export function workspaceHelp(state, panel = null) {
  const topic = panels[panel];
  if (topic) return { id: panel, title: topic[0], text: topic[1] + "\n\n" + windowHelp + "\n\n" + navigationHelp + "\n\nScrolling\n" + scrollbarHelp };
  const automata = state.mode === "automata";
  return { id: automata ? "automata" : "effects", title: automata ? "Cellular automata" : "Dynamic effects",
    text: (automata ? "Build and explore cellular automata on a movable world. Choose a rule, a starting pattern or a prepared machine; each generation updates the cells by that rule." : "Play animated text and software 3D scenes. Choose an effect, change its text or speed, and add drawings and sprites on top. Highlighted labels describe parts of the scene.") +
      "\n\nControls\n" + (automata ? "Run/Pause or Space starts/stops simulation. Step advances one generation. Random adds a scatter. Stamp places the chosen pattern; R rotates and F mirrors the next stamp. Draw paints live cells; Erase removes them." : "Run/Pause or Space starts/stops animation. Restart restarts the effect. B draws the brush character; E erases; S stamps; T clicks and types text; V pans; I interacts without drawing.") +
      "\n\n" + navigationHelp + "\n\nCtrl/Command+Z undoes; Shift+Ctrl/Command+Z redoes. Ctrl/Command+S saves. Right-click opens scene commands. Clear options remove each content type separately, or Clear all empties the scene. Alt/Option+Enter toggles fullscreen. Tab moves between controls; Enter activates; Escape closes a menu or stops typing.\n\nScrolling\n" + scrollbarHelp };
}
