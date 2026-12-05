// The game alone in a browser tab (index.html): the same rules and picture the design page
// runs, with the keyboard and the screen's clock. Serve the folder over http to play it.
import { run } from "../engine/loop.js";
import { keyboard } from "../engine/input.js";
import { makeScreen } from "../engine/screen.js";
import * as rules from "./rules.js";
import * as picture from "./draw.js";

const text = async (path) => (await fetch(path)).text();
const game = JSON.parse(await text("game.json"));
const asked = new URLSearchParams(location.search).get("scene");
const scene = game.scenes.find((s) => s.name === asked) ?? game.scenes[0];
const files = {};
for (const path of [game.palette, ...game.art, ...game.data, scene.level]) files[path] = await text(path);
const tuning = Object.fromEntries(Object.entries(rules.tweaks).map(([name, t]) => [name, t.value]));
Object.assign(tuning, JSON.parse(await text(game.tuning)));

const world = rules.load(files, scene, game);
const art = picture.prepare(files, game);
const state = rules.init(world, tuning, 1);
const screen = makeScreen(document.getElementById("screen"), game.size[0], game.size[1]);
const keys = keyboard(game.keys);
document.title = game.title;
run({
  hz: game.tick,
  update: () => rules.step(state, keys.held(), world, tuning),
  render: () => {
    picture.draw(screen.frame, state, world, art, picture.view(state, world, game.size));
    screen.show();
  },
});
