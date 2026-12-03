import { navigationHelp, scrollbarHelp } from "../src/help.js";
import { creativeById } from "./creative/catalog.js";

const controls = {
  files: "Select a file or folder, then Open; double-click or Enter also opens it. Up goes to the parent folder. New creates files or folders. Move renames or relocates an entry; Delete removes it. Import copies local text files into this computer.",
  code: "Click the source to edit JavaScript. Tab inserts two spaces. Save or Ctrl/Command+S writes the file. Run or Ctrl/Command+Enter saves and runs it in a program window. Stop ends its timers and input handlers.",
  terminal: "Type directly at the prompt. Enter runs a command; Up/Down recall history; Tab completes names; Ctrl+C interrupts. Try help, ls /Projects, cat /Projects/hello.js, or run /Examples/particles.js. Files and commands belong to this browser computer.",
  draw: "B: brush. E: erase. S: sprite stamp. T: click and type. V: pan. Change the brush character in the left tool dock; Spr chooses a sprite. Save writes the drawing. Ctrl/Command+Z undoes; Shift+Ctrl/Command+Z redoes. Layers adds, selects and hides layers; Clear empties the active layer.\n\n" + navigationHelp,
  effects: "Choose an effect with the effect-name button, including 10 PRINT maze and Virus attack. Play/Pause freezes or resumes its animation. Screensaver previews the chosen effect fullscreen; move or press a key to return. The highlighted labels belong to the scene.\n\n" + navigationHelp,
  settings: "Choose theme, font, character size, an available font weight, display effects, animation and minimize style. Fonts change the whole stage and reflow windows without changing documents or canvas zoom. The terminal font catalog includes VT323, Hack, JetBrains Mono and a cursive Victor Mono Italic. Each font offers only genuine weights. Changes save automatically after loading succeeds. Idle and countdown times use Apply timing. Account jumps to shared username and password settings. Save account applies changes at the next sign-in; blank new-password fields keep the existing password. Current password is required when one is set. Every password field has Show/Hide. Use the scrollbar or wheel to reach more settings.",
  launcher: "Type in Find apps to filter by name or purpose. Click an app to open it. Scroll to browse the full application grid. Each app's instructions are in the top Help menu when that app is active.",
  calculator: "Use the keypad or type an expression, then press Enter or =. Del removes the last character; C clears. Scientific expressions support functions such as sqrt(9) and sin(pi/2); angles use radians.",
  graph: "Enter a formula such as sin(x), x^2 or 1/x, then Plot or Enter. Click the graph to inspect a coordinate. Trigonometry uses radians.\n\n" + navigationHelp,
  calendar: "< and > change month. Select a date; Today returns to today. Note opens that date's notebook file. Notes share the computer's virtual disk.",
  notebook: "Click the text to write or select it. Save or Ctrl/Command+S writes the file. Save as chooses a different virtual path; Find selects matching text. Open the same file in Files, Code or Terminal.",
  music: "Choose a station, search for one, paste a direct HTTPS audio address, or Open audio from your device. Play/Pause controls playback. Volume changes loudness; Source opens the station's website. Audio begins after a click.",
  clock: "The clock shows local time. Stopwatch starts the stopwatch; Stop pauses it; Zero clears it. For the countdown, enter seconds and choose Start. Pause freezes the countdown; Reset clears it. The top-right menu clock also opens a calendar.",
  photobooth: "Camera starts a live ASCII camera view; Demo works without a camera. Effects opens nine previews; click one to use it. Adjust the available character, image and mirror controls. Capture saves a text photo on the virtual disk; Open photo opens the latest capture.",
  playroom: "Choose a category or type a piece name to filter. Select a piece to read about it; Open launches it. Surprise opens a random piece in the category. Each piece has its own controls and Help menu entry.",
  program: "This window is the output of a JavaScript program. Its source determines how clicks and keys behave. Stop ends its timers and input; Run starts the saved source again. Edit the source in Code to change the program.",
};
export function interfaceHelp() {
  return { id: "computer", title: "Computer",
    text: "A text-based desktop with app windows, folders and a shared virtual disk. Open apps from the Dock or Launcher, and files from desktop folders. Playroom opens a collection of editable character experiments, including three bonus pieces, within this desktop." +
      "\n\nControls\nClick a Dock icon to open or restore its app. Names stay below the icons; hover enlarges them. Double-click folders to open them. Drag a window title to move it; drag any border or corner to resize. The cursor shows horizontal, vertical or diagonal resizing. x closes; - minimizes; + maximizes; = restores. Right-click a Dock icon for its windows.\n\nTab/Shift+Tab moves between controls; Enter activates. F10 opens the menus; Escape closes menus or dialogs. Alt/Option+Enter toggles fullscreen. The clock opens a calendar; Search finds apps and files (Ctrl+Alt/Option+Shift+K).\n\nHelp follows the active app. Choose an app's Help entry for its purpose and controls. View changes the whole display; Settings controls idle dimming, screensavers and Account. Startup and screensaver wake show Sign in over the screensaver; Enter or the arrow opens the desktop. The default account is admin without a password, so its password field is hidden.\n\nScrolling\n" + scrollbarHelp };
}
export function appHelp(win, applications) {
  const app = applications.find(a => a.id === win?.app), creative = creativeById[win?.app];
  const title = app?.name ?? (win?.app === "program" ? "Program" : "Computer");
  const purpose = app?.description ?? "Run JavaScript and draw interactive output in this window.";
  const body = creative ? creative.help + "\n\nMore saves/opens projects, exports a text frame, or clears/resets the piece. Run/Play and Pause control animation when available." : controls[win?.app];
  if (!body) return interfaceHelp();
  return { id: win.app, title, text: purpose + "\n\nControls\n" + body + "\n\nScrolling\n" + scrollbarHelp };
}
