// 船着き場の画面と、舟で遊ぶ川下り、流れもの集め。決まりは river-play.ts、舟は features/boat.js。
import { openDrawer } from "../drawer.ts";
import { createDrift, createGates, createPointer } from "../props/river-play.js";
import {
  COURSES, DRIFT, GATHER_SECONDS, Gathering, ITEM_YEN, MISS_SECONDS, Race, RARE, RiverBook, SLOTS, startOf,
} from "../river-play.ts";
import { createSheet, element } from "../sheet.js";

// 3つ先の旗まで見えれば、次に曲がる向きが分かる
const SHOW_WITHIN = 60;

const seconds = (time) => (time ? `${time.toFixed(1)}秒` : "まだ");

export function create(town) {
  const { landings } = town.world;
  if (!landings.length) return { id: "river-play" };
  const boating = () => town.features.get("boat");
  const book = new RiverBook(openDrawer(town.storage, "river"));
  const courses = Object.entries(COURSES).filter(([, { from, to }]) => [from, to].every((id) => landings.some((o) => o.id === id)));
  const pointer = createPointer(town.scene);
  const status = element("div", "", document.body, { id: "river-status", className: "panel", hidden: true });
  element("style", "#rack p { margin: 4px 0; } #rack .stack { display: grid; gap: 6px; margin: 8px 0; } #rack .stack button { min-height: 44px; }", document.head);
  const sheet = createSheet({ id: "rack", title: "船着き場" });

  /** 遊んでいる間だけある。meshes は、終わったら片づける物。 */
  let play = null;
  let time = 0;

  const clear = () => {
    play?.meshes.forEach((mesh) => mesh.removeFromParent());
    play = null;
    pointer.visible = false;
    status.hidden = true;
  };

  /** お金は、終わりまで遊べたときにだけ動く。 */
  function finish(yen, words) {
    clear();
    town.wallet.money += yen;
    town.save();
    town.listener.emit("pick");
    town.say(`${words} ${yen}円もらったよ`);
  }

  function race(id) {
    sheet.hide();
    const landing = startOf(id);
    town.around.visit(landing.from);
    boating().board(landing);
    const game = new Race(id);
    play = { race: game, meshes: createGates(game.gates, town.scene) };
    town.say(`${COURSES[id].name}！ 旗の間を通って、海まで下ろう`);
  }

  function gather(landing) {
    sheet.hide();
    boating().board(landing);
    const season = town.features.get("weather")?.season ?? "spring";
    play = { gathering: new Gathering(boating().boat), names: [...DRIFT[season], RARE], meshes: createDrift(SLOTS, season, town.scene) };
    town.say(`流れてくる${DRIFT[season].join("と")}に、舟で触れて集めよう`);
  }

  function open(landing) {
    sheet.body.replaceChildren();
    element("p", "舟は、ただで借りられるよ。どの船着き場で返してもいいよ", sheet.body);
    const actions = element("div", "", sheet.body, { className: "stack" });
    const busy = town.board.active;
    const button = (text, use, disabled = false) => element("button", text, actions, { type: "button", disabled }).addEventListener("click", use);
    button("自由にこぐ", () => {
      sheet.hide();
      boating().board(landing);
    });
    for (const [id, { name, reward }] of courses) button(`${name}（${reward}円）`, () => race(id), busy);
    button(`流れもの集め（${GATHER_SECONDS}秒、1つ${ITEM_YEN}円）`, () => gather(landing), busy);
    if (busy) element("p", "川の遊びは、いまの依頼が終わってからね", sheet.body);
    for (const [id, { name, from }] of courses) {
      element("p", `${name}（${landings.find((o) => o.id === from).name}から）のいちばん：${seconds(book.records.times[id])}`, sheet.body);
    }
    element("p", `流れもの集めのいちばん：${book.records.most ? `${book.records.most}こ` : "まだ"}`, sheet.body);
    sheet.show(`船着き場：${landing.name}`);
  }

  function stepRace(dt, boat) {
    const { race: game } = play;
    const event = game.update(dt, boat);
    if (event?.type === "finished") {
      const { name, reward } = COURSES[game.id];
      const best = book.timed(game.id, event.seconds);
      const late = event.missed ? `（旗${event.missed}本で${event.missed * MISS_SECONDS}秒増し）` : "";
      return finish(reward, `${name}は ${seconds(event.seconds)}${late}！${best ? " 新記録！" : ""}`);
    }
    if (event?.type === "missed") town.say(`旗を通りそこねた。${MISS_SECONDS}秒増えるけど、続けられるよ`);
    if (event?.type === "passed") town.listener.emit("pick");
    play.meshes.forEach((mesh, i) => (mesh.visible = Math.hypot(game.gates[i].middle.x - boat.x, game.gates[i].middle.z - boat.z) < SHOW_WITHIN));
    const { x, z } = game.gates[game.next].middle;
    pointer.visible = true;
    pointer.position.set(x, 2.5 + Math.sin(time * 4) * 0.15, z);
    return `${COURSES[game.id].name} ${game.seconds.toFixed(1)}秒 旗${game.next}/${game.gates.length}`;
  }

  function stepGathering(dt, boat) {
    const { gathering, names, meshes } = play;
    const caught = gathering.update(dt, boat);
    if (caught.length) {
      town.listener.emit("pick");
      if (caught.includes(2)) town.say(`${names[2]}だ！`);
    }
    if (!gathering.left) {
      const best = book.gathered(gathering.total);
      return finish(gathering.yen, `${gathering.total}こ集めたよ！${best ? " 新記録！" : ""}`);
    }
    gathering.items.forEach((item, i) => {
      meshes[i].position.set(item.x, 0.02 + Math.sin(time * 2 + i) * 0.05, item.z);
      meshes[i].rotation.set(Math.sin(time * 1.3 + i) * 0.12, time * 0.4 + i, 0);
    });
    return `流れもの集め 残り${Math.ceil(gathering.left)}秒 ${gathering.total}こ`;
  }

  return {
    id: "river-play",
    book,
    get playing() { return Boolean(play); },
    get race() { return play?.race; },
    get gathering() { return play?.gathering; },
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close: sheet.hide,
    show: open,
    step(dt, { paused }) {
      if (!play || paused || !dt) return;
      const boat = boating().boat;
      if (!boat) {
        clear();
        return town.say("川の遊びは、またいつでもできるよ");
      }
      time += dt;
      const text = play.race ? stepRace(dt, boat) : stepGathering(dt, boat);
      if (!text) return;
      if (status.textContent !== text) status.textContent = text;
      status.hidden = false;
    },
  };
}
