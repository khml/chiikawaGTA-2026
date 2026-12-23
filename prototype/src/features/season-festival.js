// お祭り広場の季節のお祭り。季節は天気の遊びに合わせ、いまの季節の屋台と遊びだけを出す。中身と決まりは areas/festival/seasons.ts。
import {
  claim, FESTIVALS, Lanterns, LANTERNS, Market, PetalCatch, PETALS, POOL, PRODUCE, SHOOT, Squirt, STALL, STAND, VENUE, VENUE_TURN, venuePoint,
} from "../areas/festival/seasons.ts";
import { createSeason } from "../areas/festival/season-view.js";
import { CAST } from "../cast.js";
import { createSheet, element } from "../sheet.js";
import { createBubble } from "../villager-view.js";

const STALL_REACH = 1.2;
const LANTERN_REACH = 0.9;
// この距離まで来ると住人と仲間が集まり、離れると散歩へ戻る。出入りのたびに集まり直さないよう、差を付ける
const GATHER = { near: 9, far: 13 };
// これより会場を離れたら、遊びをやめたと見なす
const LEAVE = 7;
const INVITE_SECONDS = 4;
const RESIDENT_SEATS = [-0.8, 0.2, 1.2, 2.2].map((ahead) => venuePoint(ahead - 0.4, -2.5));
const COMPANION_SPOTS = [-0.9, 0.3, 1.5].map((ahead) => venuePoint(ahead, 2.5));
const CHEER_SECONDS = 3;

export function create(town) {
  const index = town.views.findIndex(({ area }) => area.id === "festival");
  if (index < 0) return { id: "season-festival" };
  const view = town.views[index];
  const { center } = view.area;
  const world = ({ x, z }) => ({ x: x + center.x, z: z + center.z });
  const [venue, stand, stall, pool, shoot] = [VENUE, STAND, STALL, POOL, SHOOT].map(world);
  const seats = RESIDENT_SEATS.map(world);
  const spots = COMPANION_SPOTS.map(world);
  const lanterns = LANTERNS.map(world);
  const stallSolid = { ...stall, r: STALL.r };
  const lanternSolids = lanterns.map((p) => ({ ...p, r: 0.24 }));
  const usualLines = view.people.map(({ lines }) => lines);

  const season = () => town.features.get("weather").season;
  const gapTo = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const local = ({ x, z }) => ({ x: x - center.x, z: z - center.z });

  let look = null;
  let time = 0;
  /** 遊んでいる間の { season, game, who }。 */
  let playing = null;
  let gathered = false;
  let cheering = 0;
  let stayed = 0;
  let invited = null;
  const bubbles = new Map();

  const sheet = createSheet({ id: "season-market", title: FESTIVALS.autumn.name, onClose: () => playing?.season === "autumn" && stop() });
  const status = element("div", "", document.body, { id: "season-status", className: "panel", hidden: true });

  function stop() {
    playing = null;
    status.hidden = true;
    look?.show(null, time);
    sheet.hide();
  }

  function finish(won) {
    const { season: id } = playing;
    const festival = FESTIVALS[id];
    stop();
    if (!won) return town.say("おしい！ もう一回あそべるよ");
    cheering = CHEER_SECONDS;
    view.villagers.cheer("やったね！", 0.2);
    town.listener.emit("pick");
    if (!claim(town.shop, id)) return town.say("大成功！ また遊びに来てね");
    town.save();
    town.say(`大成功！「${festival.reward.name}」をもらったよ。おうちに飾れるよ`);
  }

  function start() {
    const id = season();
    const Game = { spring: PetalCatch, summer: Squirt, autumn: Market, winter: Lanterns }[id];
    const who = town.leader;
    playing = { season: id, game: new Game(), who };
    town.say(FESTIVALS[id].how);
    if (id === "summer") {
      who.position.set(shoot.x, 0, shoot.z);
      who.object.rotation.y = Math.atan2(pool.x - shoot.x, pool.z - shoot.z);
      // 的の並びが画面の横になるよう、とばす人の後ろから映す
      Object.assign(town.view, { yaw: VENUE_TURN, pitch: 0.6 });
    }
    if (id === "autumn") showMarket();
  }

  function showMarket(note = "") {
    const { game } = playing;
    sheet.body.textContent = "";
    element("small", note || `注文 ${game.round + 1}/3`, sheet.body);
    if (game.memorizing) {
      const list = element("ol", "", sheet.body);
      for (const item of game.order) element("li", PRODUCE[item], list);
      const ready = element("button", "おぼえた！", sheet.body, { type: "button" });
      ready.style.width = "100%";
      ready.addEventListener("click", () => {
        game.ready();
        showMarket();
      });
    } else {
      element("p", `かご：${game.basket.map((i) => PRODUCE[i]).join("、") || "からっぽ"}（${game.basket.length}/${game.order.length}）`, sheet.body);
      const grid = element("div", "", sheet.body);
      grid.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:6px";
      PRODUCE.forEach((name, i) => element("button", name, grid, { type: "button" }).addEventListener("click", () => pick(i)));
    }
    sheet.show();
  }

  function pick(item) {
    const result = playing.game.pick(item);
    if (result === "clear") return finish(true);
    town.listener.emit("pick");
    showMarket(result === "wrong" ? "ちがったみたい。新しい注文だよ" : result === "round" ? "ぴったり！ つぎの注文だよ" : "");
  }

  const quit = { label: "やめる", use: stop };
  const squirt = {
    label: "水をとばす",
    use(repeated) {
      if (repeated) return;
      const result = playing.game.shoot();
      if (!result) return;
      town.listener.emit("splash", { at: pool });
      if (result === "clear" || result === "over") return finish(result === "clear");
      town.say(result === "hit" ? "当たった！" : "はずれた…");
    },
  };

  /** 灯りの夜の間は、近い灯りが行動ボタンの相手になる。 */
  function lanternTarget(at) {
    if (playing?.season !== "winter") return null;
    const gaps = lanterns.map((p) => gapTo(p, at));
    const gap = Math.min(...gaps);
    if (gap > LANTERN_REACH) return null;
    const i = gaps.indexOf(gap);
    return {
      gap: gap - 0.2,
      label: "灯りにふれる",
      use() {
        town.listener.emit("pick");
        if (playing.game.press(i)) finish(true);
      },
    };
  }

  /** 広場へ着いたときと、季節を替えたときに、お祭りの場所を知らせる。 */
  function invite(dt, here) {
    if (!here || town.board.active || town.concert) return (stayed = 0);
    if ((stayed += dt) < INVITE_SECONDS || invited === season()) return;
    invited = season();
    town.say(`${FESTIVALS[invited].name}を開いているよ。桃色の輪の屋台へ`);
  }

  function setLines(id) {
    view.people.forEach((person, i) => (person.lines = id ? FESTIVALS[id].lines : usualLines[i]));
  }

  function dress() {
    const id = season();
    if (look?.season === id) return;
    look?.dispose();
    look = null;
    // 広場が遠くて見えない間は作らない
    if (!view.detail.visible) return;
    look = createSeason(id, view.detail);
    setLines(id);
  }

  function gather(dt) {
    const gap = gapTo(town.leader.position, venue);
    // 演奏会は客を呼び直すので、こちらは手を引く
    if (town.concert) return (gathered = false);
    if (!gathered && gap < GATHER.near) {
      gathered = true;
      view.villagers.gather(seats, venue, town.obstacles(), town.bounds);
      const lines = FESTIVALS[season()].companions;
      town.characters.forEach((c, i) => c !== town.leader && c.object.visible && !town.together && say(c, lines[i % lines.length]));
    } else if (gathered && gap > GATHER.far) {
      gathered = false;
      view.villagers.disperse();
    }
    if (cheering > 0 && (cheering -= dt) <= 0) view.villagers.cheer(null);
    for (const [character, bubble] of bubbles) {
      if (bubble.left > 0 && (bubble.left -= dt) <= 0) bubble.say(null);
    }
  }

  function say(character, text) {
    let bubble = bubbles.get(character);
    if (!bubble) {
      bubble = createBubble();
      bubble.sprite.position.y = CAST.find(({ name }) => name === character.name).top + 0.05;
      character.object.add(bubble.sprite);
      bubbles.set(character, bubble);
    }
    bubble.say(text);
    bubble.left = CHEER_SECONDS;
  }

  function play(dt) {
    const { game, season: kind, who } = playing;
    const gone = town.indoors.active || town.driving || town.board.active || town.concert || town.flight.flyer
      || town.leader !== who || season() !== playing.season || gapTo(who.position, venue) > LEAVE;
    if (gone) return stop();
    let text = "";
    if (kind === "spring") {
      const event = game.update(dt, local(who.position));
      if (event === "clear" || event === "over") return finish(event === "clear");
      if (event === "caught") town.listener.emit("pick");
      text = `花びら ${game.caught}/${PETALS.goal}　のこり${Math.ceil(game.left)}秒`;
    } else if (kind === "summer") {
      game.update(dt);
      text = `的 ${game.hits}/3　水 あと${game.shots}回`;
    } else if (kind === "winter") {
      text = `灯り ${game.lit.filter(Boolean).length}/${game.lit.length}`;
    }
    status.hidden = !text || sheet.open;
    if (status.textContent !== text) status.textContent = text;
  }

  return {
    id: "season-festival",
    get playing() { return playing; },
    get dressed() { return look?.season ?? null; },
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close: () => sheet.hide(),
    get shot() { return playing?.season === "summer" ? { focus: { x: pool.x, y: 0.5, z: pool.z }, distance: 5 } : null; },
    get busy() { return playing?.season === "summer" ? quit : null; },
    get action() { return playing?.season === "summer" ? squirt : null; },
    get solids() { return season() === "winter" ? [stallSolid, ...lanternSolids] : [stallSolid]; },
    target(at) {
      if (at.indoors) return null;
      const lantern = lanternTarget(at);
      const gap = gapTo(at, stand);
      let mine = null;
      if (gap < STALL_REACH) {
        if (playing) mine = { gap, ...quit };
        else if (!town.occupied) mine = { gap, label: `${FESTIVALS[season()].name}で遊ぶ`, use: start };
      }
      return lantern && (!mine || lantern.gap < mine.gap) ? lantern : mine;
    },
    drive(character) {
      if (!gathered) return null;
      const i = town.characters.filter((c) => c !== town.leader).indexOf(character);
      const spot = spots[i];
      // 遠くに残った仲間をまっすぐ呼ぶと、建物につかえる
      if (!spot || gapTo(character.position, venue) > GATHER.far) return null;
      const [dx, dz] = [spot.x - character.position.x, spot.z - character.position.z];
      const away = Math.hypot(dx, dz);
      if (away > 0.4) return { direction: { x: dx / away, z: dz / away } };
      character.object.rotation.y = Math.atan2(venue.x - character.position.x, venue.z - character.position.z);
      return { direction: { x: 0, z: 0 } };
    },
    step(dt, { indoors, paused }) {
      dress();
      // 天気の遊びは止まっている間も一言を書き直すので、こちらも毎回書く
      for (const state of view.villagers.list) state.remarks = FESTIVALS[season()].remarks;
      if (paused) return;
      time += dt;
      invite(dt, !indoors && town.here === view.area);
      if (indoors) return playing && stop();
      gather(dt);
      if (playing) play(dt);
      look?.show(playing?.game ?? null, time);
    },
  };
}
