// Native character applications. References inform interactions, not embedded engines.
const entries = [
  ["orchestra", "Glyph Orchestra", "Sound", "Arrange notes on an eight-voice sequencer.", "Click a step to add or remove a note. Play starts the playhead and sound; Tempo changes its speed.", "|o|\n-o-"],
  ["recursive", "Recursive Desktop", "Systems", "Live windows within windows; drag to change recursion.", "Choose a live source window. Drag the nested frame; Depth changes the number of recursions.", "[[]]\n[__]"],
  ["living-notebook", "Living Notebook", "Words", "A notebook with named, reactive calculations.", "Write one assignment per line, such as coffee = 4 and total = coffee * 3. Results update as you type.", "a=2\nb=a"],
  ["terrarium", "Character Terrarium", "Worlds", "Feed creatures and grow a small, editable ecosystem.", "Choose Food, Plant or Creature, then paint. Creatures seek food, spend energy and reproduce when fed.", "v o\n|_|"],
  ["wobble", "Wobble Ink", "Drawing", "Three-frame character strokes with editable originals.", "Drag to draw. Wobble animates three variations while retaining the original stroke. Undo removes the last stroke.", "~//\n/_~"],
  ["feedback", "Feedback Mirror", "Drawing", "Offset, mirror and decay a character feedback field.", "Drag to seed the field. Mirror, Offset, Decay and Threshold change how each generation inherits the previous frame.", "><\n><"],
  ["sand", "Sand Mailbox", "Worlds", "Falling letters, floating punctuation and word walls.", "Drag to pour letters or punctuation. Choose Wall to place solid words. Erase removes material under the pointer.", ":A:\n___"],
  ["loom", "Letter Loom", "Drawing", "Weave a repeating notation into an exportable stamp.", "Edit the thread notation, choose Plain, Twill or Basket, then export the woven character tile.", "#:#\n:#:"],
  ["cards", "Card World", "Words", "Linked cards with editable text, drawings and scripts.", "Edit a card, add another and Link them. Each card can run a short JavaScript script in the existing bounded runtime.", "[>]\n[=]"],
  ["adventure", "Pocket Adventure", "Worlds", "Author rooms, collect keys and talk to characters.", "Arrow keys or the direction buttons move. Collect k, open D, talk at ?, and use > to change rooms. Edit paints the map.", "@k\n#D#"],
  ["puzzle", "Rule Puzzle", "Worlds", "Push boxes, change rules, undo and edit levels.", "Push $ onto every dot. Arrow keys move. Undo reverses a move. Edit changes walls, goals and boxes; Push can be disabled.", "$ .\n#@#"],
  ["gallery", "One-line Gallery", "Code", "Animate and save bounded cell expressions.", "Edit an arithmetic expression using x, y and t, then Apply. No host JavaScript runs here. Save variant keeps a remix.", "f(x)\n~t~"],
  ["constellation", "Rhythm Constellation", "Sound", "Place notes around an orbit and hear passing markers.", "Click to place a note. Play lets the orbiting marker trigger each star. Choose a pitch or clear the constellation.", "* o\n.*."],
  ["postcards", "Sound Postcards", "Sound", "Draw and save a card with its own short melody.", "Paint on the card. Edit its caption and CDEFGAB/dot rhythm. Play animates the card and plays the authored notes.", "[~]\n|o|"],
  ["weather", "Typographic Weather", "Words", "Blow, attract or repel editable words.", "Move the pointer through the words. Wind pushes them; Attract and Repel use the pointer as a force. Words changes the text.", "~a\nb ~"],
  ["flock", "Desktop Flock", "Worlds", "Birds react to the pointer and perch on window edges.", "Move the pointer to scatter birds. They seek nearby window borders when calm. Add birds or change their behavior.", "v v\n_v_"],
  ["gravity", "Gravity Desk", "Worlds", "Toss character objects into a bouncing desk tray.", "Click to toss an object; drag one to throw it. Objects collide with the tray and visible desktop window edges.", "[o]\n___"],
  ["elastic", "Elastic Letters", "Words", "Grab letters, stretch their springs and release.", "Drag a letter away from its resting line. Release to let its damped spring settle. Word and Stiffness change the scaffold.", "A-B\n ~ "],
  ["wires", "Wire Garden", "Systems", "Connect clocks, switches, counters, gates and notes.", "Wire connects two clicked nodes. Toggle changes a switch. Add inserts a node; Step advances every signal by one tick.", "o-o\n| >"],
  ["logic", "Logic Microscope", "Systems", "Step through gates and inspect the reason for each change.", "Toggle inputs A and B, then Step to evaluate the selected gate. The truth table and highlighted explanation follow the actual state.", "01>\n &= "],
  ["scrubber", "Time Scrubber", "Systems", "Rewind Life, edit the past and branch a simulation.", "Step records a generation. Back and Forward scrub history. Editing an earlier frame discards its future and starts a new branch.", "<|>\n#.#"],
  ["magnets", "Semantic Magnets", "Words", "Tagged fragments gather around matching word magnets.", "Drag a magnet. Matching word#tag fragments follow it. Add magnet creates a new group; Fragments edits the tagged words.", "N S\n:a:"],
  ["alchemist", "Palette Alchemist", "Drawing", "Route a control into glyph density, motion or pattern size.", "Route selects what the knob changes. Turn it with - and +. Recipe changes the field; Ink uses only the current theme's colors.", "a>#\n~o~"],
  ["treasure", "Treasure Folders", "Worlds", "Walk through the real virtual disk as a small world.", "Click a file or move @ with arrows. Open reads the nearest selected object; folders lead to the next room. New note creates a real file.", "+$\n|@|"],
];
export const creativeApps = entries.map(([id, name, category, description, help, icon]) => ({ id, name, category, description, help, icon, creative: true }));
export const bonusApps = [
  { id: "pads", name: "Glyph Pads", category: "Sound", description: "A playable sixteen-pad instrument and phrase recorder.", help: "Tap a pad or use ASDF / GHJK / QWER / TYUI. Record retains a phrase, Loop replays it; sound starts only after a gesture.", icon: "[][]\n[][]" },
  { id: "tape", name: "Gesture Tape", category: "Drawing", description: "Record pointer strokes, loop, reverse and remix their speed.", help: "Record and drag to capture a gesture. Loop replays the retained path; Reverse and Speed change playback without changing the original.", icon: "o=o\n|~|" },
  { id: "prompt-sketch", name: "Prompt Sketch", category: "Code", description: "A tiny editable drawing language for text pieces.", help: "Use text x y words, line x y x y glyph, circle x y radius, ink accent, wave or clear. Apply runs a bounded native character program.", icon: ">_\n[~]" },
].map(app => ({ ...app, creative: true, launcher: false }));
export const allCreativeApps = [...creativeApps, ...bonusApps];
export const creativeById = Object.fromEntries(allCreativeApps.map(a => [a.id, a]));
export const isCreative = id => Object.hasOwn(creativeById, id);
export const creativeCategories = ["All", "Drawing", "Sound", "Words", "Worlds", "Systems", "Code"];
