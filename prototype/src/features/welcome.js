// 始めの案内と、場所の紹介の札。いつ出すかの決まりは welcome.ts。
// 操作のしかたは guide.js とPCの説明が受け持つので、ここでは「次に何をするか」だけを言う。
import { openDrawer } from "../drawer.ts";
import { fishingSpot } from "../fishing.ts";
import { element } from "../sheet.js";
import { onPress } from "../touch.js";
import { BOX } from "../town-works.ts";
import { DRAWER, hasRecords, STEPS, Welcome } from "../welcome.ts";
import { GARAGE } from "./garage.js";

const LINES = {
  walk: "いっしょに町をおさんぽしよう！",
  talk: "町の人に近づくと、お話しできるよ",
  quest: "依頼を1つ、やってみよう。行き先は上の案内に出るよ",
  car: "停まっている車に、乗ってみよう",
  board: "掲示板を見ると、ほかの依頼も選べるよ",
};
const CHEER = "これで町歩きはばっちり！";
const SHORT = { walk: "歩く", talk: "話す", quest: "依頼を終える", car: "車に乗る", board: "掲示板を見る" };

const PLACE_LINES = {
  shop: "お店だよ。帽子や道具が買えるよ",
  home: "おうちだよ。中で、もようがえができるよ",
  bookshop: "本屋さんだよ。中の本棚で、本が読めるよ",
  garage: "ガレージだよ。車の色や形を変えられるよ",
  works: "町づくりの箱だよ。お金を入れると、町に物が増えるよ",
  ramen: "ラーメン屋さんだよ。お手伝いもできるよ",
  stage: "舞台だよ。演奏会にちょうせんできるよ",
  swim: "海の家だよ。うきわを借りて泳げるよ",
  fishing: "ここは釣りができるよ。釣り竿はお店にあるよ",
};

const STYLE = `
#welcome { position: fixed; z-index: 1; left: 50%; top: 16px; transform: translateX(-50%); display: flex; align-items: center; gap: 8px; box-sizing: border-box; width: max-content; max-width: 320px; font-size: 13px; line-height: 1.45; pointer-events: none; }
#welcome b { display: block; font-size: 11px; color: #6b5a4a; }
#welcome button { flex: none; pointer-events: auto; min-width: 44px; min-height: 40px; padding: 0 8px; border: 0; border-radius: 8px; background: #eee; color: #333; font: 700 12px/1.3 system-ui, sans-serif; cursor: pointer; }
/* PCの狭い窓で真ん中に置くと、左の依頼と操作の説明に重なる */
@media (max-width: 960px) { body:not(.touch) #welcome { left: 322px; transform: none; max-width: max(180px, calc(100vw - 520px)); } }
body.touch #welcome { top: calc(var(--t) + 112px); max-width: calc(100vw - 20px); font-size: 12px; }
@media (orientation: portrait) and (max-width: 360px) { body.touch #welcome { top: calc(var(--t) + 158px); } }
@media (orientation: landscape) { body.touch #welcome { top: calc(var(--t) + 62px); max-width: 300px; } }
body:is(.cooking, .reading, .decorating, .shopping, .photographing, .performing, .indoors) #welcome { display: none; }
#notice li.welcome-row small { font-size: 12px; }
`;

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** 紹介する場所。エリアを外して作った町では、その場所を飛ばす。 */
function placesOf(areas) {
  const area = (id) => areas.find((a) => a.id === id);
  const from = (id, p) => area(id) && p && { x: area(id).center.x + p.x, z: area(id).center.z + p.z };
  const landmark = (kind) => areas.flatMap((a) => a.landmarks).find((o) => o.kind === kind);
  return [
    { id: "shop", at: areas.find((a) => a.shop)?.shop, reach: 3.5 },
    { id: "home", at: landmark("home"), reach: 5 },
    { id: "bookshop", at: landmark("bookshop"), reach: 4 },
    { id: "garage", at: from("meadow", GARAGE), reach: 5 },
    // 始める所のすぐそばにあるので、狭くする
    { id: "works", at: from("meadow", BOX), reach: 2 },
    { id: "ramen", at: from("forest", area("forest")?.kitchen?.guest), reach: 5 },
    { id: "stage", at: areas.flatMap((a) => a.missions).find((m) => m.spot)?.start, reach: 5 },
    { id: "swim", at: from("beach", area("beach")?.sea.rental), reach: 4 },
  ].filter(({ at }) => at);
}

export function create(town) {
  const drawer = openDrawer(town.storage, DRAWER);
  const welcome = new Welcome(drawer, hasRecords(town.storage));
  const places = placesOf(town.areas);
  const finished = () => Object.values(town.wallet.done ?? {}).reduce((sum, times) => sum + times, 0);

  element("style", STYLE, document.head);
  const card = element("div", "", document.body, { id: "welcome", className: "panel", hidden: true });
  const words = element("div", "", card);
  words.setAttribute("role", "status");
  const speaker = element("b", "", words);
  const line = element("span", "", words);
  const skip = element("button", "とばす", card, { type: "button" });
  skip.setAttribute("aria-label", "始めの案内をとばす");

  function skipAll() {
    welcome.skip();
    card.hidden = true;
    town.say("案内はおしまい。掲示板から、また見られるよ");
  }
  onPress(skip, skipAll);

  // 「☰」は小さい画面でいっぱいなので、見直しは掲示板の画面の中に置く
  town.notice.addRows((list) => {
    const heading = element("li", "はじめての案内", null, { className: "area" });
    const row = element("li", "", null, { className: "welcome-row" });
    const about = element("div", "", row);
    element("small", STEPS.map((step) => SHORT[step]).join(" → "), about);
    const active = welcome.state === "active";
    const button = element("button", active ? "とばす" : "もう一度", row, { type: "button" });
    button.setAttribute("aria-label", active ? "始めの案内をとばす" : "始めの案内をもう一度見る");
    button.addEventListener("click", () => {
      town.notice.hide();
      if (active) return skipAll();
      welcome.replay(finished());
      // 掲示板を開いて押したので、ここで見たことにはしない
      reading = true;
    });
    list.prepend(heading, row);
  });

  let reading = false;
  let last = null;
  let shown = "";

  function watch() {
    if (town.notice.open && !reading) welcome.achieve("board");
    reading = town.notice.open;
    welcome.finished(finished());
    if (town.driving) welcome.achieve("car");
    if (town.driving || town.indoors.active) return void (last = null);
    const { x, z } = town.leader.position;
    const moved = last?.who === town.leader ? distance(last, { x, z }) : 0;
    // 部屋の出入りや、置き直しで飛んだ分は、歩いたことにしない
    if (moved < 0.5) welcome.walked(moved);
    last = { who: town.leader, x, z };
    if (town.near.some(({ villagers }) => villagers.list.some((v) => v.talking))) welcome.achieve("talk");
  }

  /** ほかの画面、遊び、知らせ、操作の案内と重ねない。遊びの残り数は、それぞれの遊びが作るので、町によっては無い。 */
  const free = () => !town.occupied && !town.indoors.active
    && ["guide", "guide-all", "menu", "who-list", "mission-detail", "toast"].every((id) => document.getElementById(id).hidden)
    && ["play-status", "season-status", "river-status"].every((id) => document.getElementById(id)?.hidden ?? true);

  function nearby() {
    const here = town.leader.position;
    const place = places.find(({ id, at, reach }) => !welcome.seen.has(id) && distance(here, at) < reach);
    if (place) return place.id;
    return !welcome.seen.has("fishing") && fishingSpot(here, town.areas) ? "fishing" : null;
  }

  function show(next) {
    card.hidden = !next;
    if (!next) return;
    const text = next.kind === "step" ? LINES[next.id] : next.kind === "place" ? PLACE_LINES[next.id] : CHEER;
    skip.hidden = next.kind !== "step";
    // 毎回書き換えると、読み上げが繰り返される
    if (shown === text) return;
    shown = text;
    const friend = town.characters.find((_, i) => i !== town.active);
    speaker.textContent = friend.name;
    line.textContent = text;
  }

  return {
    id: "welcome",
    every: 1 / 15,
    welcome,
    step(dt, { paused }) {
      watch();
      const can = !paused && free();
      show(welcome.update(dt, can, can ? nearby() : null));
    },
  };
}
