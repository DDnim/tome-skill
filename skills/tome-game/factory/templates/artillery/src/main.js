// The game alone in a browser tab (index.html): the same rules and picture the design page
// runs, with the keyboard, the mouse and the screen's clock. Serve the folder over http to
// play it. Two players at one keyboard: the turn says whose hands are on it.
import { run } from "../engine/loop.js";
import { keyboard } from "../engine/input.js";
import { pointer } from "../engine/pointer.js";
import { makeScreen } from "../engine/screen.js";
import * as rules from "./rules.js";
import * as picture from "./draw.js";

const text = async (path) => (await fetch(path)).text();
const game = JSON.parse(await text("game.json"));
const asked = new URLSearchParams(location.search);
const scene = game.scenes.find((s) => s.name === asked.get("scene")) ?? game.scenes[0];
const files = {};
for (const path of [game.palette, game.font, ...game.art, ...game.data, scene.level]) files[path] = await text(path);
const tuning = Object.fromEntries(Object.entries(rules.tweaks).map(([name, t]) => [name, t.value]));
Object.assign(tuning, JSON.parse(await text(game.tuning)));

const world = rules.load(files, scene, game);
const art = picture.prepare(files, game);
const state = rules.init(world, tuning, Number(asked.get("seed")) || (Date.now() % 1000000) + 1);
const canvas = document.getElementById("screen");
const screen = makeScreen(canvas, game.size[0], game.size[1]);
const keys = keyboard(game.keys);
const mouse = pointer(canvas, game.size);
document.title = game.title;
run({
  hz: game.tick,
  update: () => {
    const input = keys.held();
    const click = mouse.taken().pop();
    const tap = click ? mouse.hit(rules.things(state, world), click) : null;
    if (tap) input.tap = tap;
    rules.step(state, input, world, tuning);
  },
  render: () => {
    const hover = mouse.hit(rules.things(state, world), mouse.at());
    canvas.style.cursor = hover ? "pointer" : "";
    picture.draw(screen.frame, state, world, art, [0, 0], { hover });
    screen.show();
  },
});
