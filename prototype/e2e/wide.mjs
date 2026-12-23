// 広い草原から、4つのエリアへ車で行って戻れることと、外側の景色を確かめる。
import { PASSAGE_LENGTH, SIDES, TOWN_HALF } from "../src/layout.js";

const HALF = 30;
const RING = TOWN_HALF - 14;
const VIEWS = [[1, -RING, Math.PI / 2, 0.28], [RING, 1, 0, 0.28], [-RING * 0.85, RING * 0.85, 0.8, 0.28], [RING * 0.85, -RING * 0.85, -2.4, 0.28]];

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

  await ok("草原だけが広い", `game.areas.every(a=>a.half===(a.side?${HALF}:${TOWN_HALF}))`);
  await ev("window.__opened=true;game.views.forEach(v=>v.traffic.cars.length=0)");
  const sides = await ev("game.areas.filter(a=>a.side).map(({id,name,side})=>({id,name,side}))");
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
  for (const [i, [px, pz, yaw, pitch]] of VIEWS.entries()) {
    await ev(`game.characters.forEach((c,i)=>c.position.set(${px}+(i%2)*0.9,0,${pz}+(i>>1)*0.9));Object.assign(game.view,{yaw:${yaw},pitch:${pitch},distance:8,target:null})`);
    await adv(0.3);
    await shot(`outer-${i}`);
  }
}
