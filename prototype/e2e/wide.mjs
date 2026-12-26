// 広い草原から、4つのエリアへの広い通路を車で行って戻れることと、外側の街並みの昼と夜の景色を確かめる。
import { SIZES } from "../src/area-sizes.ts";
import { PASSAGE_LENGTH, SIDES, TOWN_HALF } from "../src/layout.ts";
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";
import { landscape } from "./areas.mjs";

export const checks = {
  files: [paths.areas, paths.areaSizes, paths.layout, paths.settling, paths.driving, paths.onFoot, paths.outskirts,
    paths.meadowNooks],
  pcFiles: landscape,
  suites: byScreen("wide", [undefined, PHONES[0]]),
};

// 地区ごとの眺め。[名前, 立つ場所, 見る先]
const VIEWS = [
  ["houses", [34, -21], [16, -31]], ["park", [-28, -13], [-37, -29]], ["water", [-24, 24], [-34, 35]], ["farm", [42, 28], [32, 12]],
  ["boulevard", [-20, -44], [20, -46]], ["shopping", [8, 44], [22, 30]], ["windmill", [36, 40], [46, 46]],
  ["to-field", [1, -48], [1, -80]], ["to-festival", [48, 1], [80, 1]], ["to-beach", [-1, 48], [-1, 80]], ["to-forest", [-48, 1], [-80, 1]],
];

export default async function ({ adv, check, down, ev, ok, shot, tap, up }) {
  /** 前へ進むキーを押し続け、中心線の上を along まで走る。 */
  async function drive(side, along, sign) {
    const { x, z } = SIDES[side];
    await ev(`game.view.yaw=${Math.atan2(-x * sign, -z * sign)};game.cars[0].state.heading=${Math.atan2(x * sign, z * sign)};game.cars[0].damage.repair()`);
    await down("KeyW", "w");
    let done = false;
    for (let i = 0; i < 80 && !done; i++) {
      await adv(0.5);
      done = await ev(`(game.cars[0].state.x*${x}+game.cars[0].state.z*${z}-${along})*${sign}>0`);
    }
    await up("KeyW", "w");
    await down("Space", " ");
    await adv(1.5);
    await up("Space", " ");
    return done;
  }

  await ok("どの町も、決めた広さになっている", `(()=>{const sizes=${JSON.stringify(SIZES)};return game.areas.every(a=>a.half===sizes[a.id])})()`);
  await ev("window.__opened=true;game.views.forEach(v=>v.traffic.cars.length=0)");
  const sides = await ev("game.areas.filter(a=>a.side&&!a.beyond).map(({id,name,side})=>({id,name,side}))");
  for (const { id, name, side } of sides) {
    const { x, z, at } = SIDES[side];
    const start = { x: x * 23 + Math.abs(z) * at, z: z * 23 + Math.abs(x) * at };
    await ev(`(()=>{if(game.driving===-1){Object.assign(game.cars[0].state,{x:${start.x},z:${start.z},speed:0,steer:0,heading:${Math.atan2(x, z)}});
      const s=game.cars[0].state;game.characters[game.active].position.set(s.x+Math.cos(s.heading)*1.4,0,s.z-Math.sin(s.heading)*1.4)}
      else Object.assign(game.cars[0].state,{x:${start.x},z:${start.z},speed:0,steer:0});game.view.target=null})()`);
    await adv(0.1);
    if ((await ev("game.driving")) === -1) {
      await tap("KeyE", "e");
      await adv(0.8);
    }
    const there = await drive(side, TOWN_HALF + PASSAGE_LENGTH + 14, 1);
    check(`${name}へ車で行ける`, there && (await ev("game.area.id")) === id, await ev("game.area.id"));
    const back = await drive(side, 24, -1);
    check(`${name}から車で草原へ戻れる`, back && (await ev("game.area.id")) === "meadow", await ev("game.area.id"));
  }
  await ok("行き来の間、読み込み直していない", "window.__opened===true");
  await ev("game.board.wait()");
  await down("Space", " ");
  await adv(1);
  await up("Space", " ");
  await tap("KeyE", "e");
  await adv(0.5);
  // 景色を見る写真なので、画面の表示は隠す
  await ev('document.head.insertAdjacentHTML("beforeend","<style>body *:not(canvas:first-of-type){visibility:hidden!important}</style>")');
  for (const [time, clock] of [["day", 0], ["night", 300]]) {
    for (const [name, [px, pz], [tx, tz]] of VIEWS) {
      const yaw = Math.atan2(px - tx, pz - tz);
      await ev(`game.clock.set(${clock});game.characters.forEach((c,i)=>c.position.set(${px}+(i%2)*0.9,0,${pz}+(i>>1)*0.9));Object.assign(game.view,{yaw:${yaw},pitch:0.42,distance:9,target:null})`);
      await adv(0.3);
      await shot(`${name}-${time}`);
    }
  }
}
