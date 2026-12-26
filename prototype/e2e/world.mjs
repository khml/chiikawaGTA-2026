// エリアの行き来。車、徒歩、仲間連れのそれぞれで、草原から出て戻る。相手のエリアは #to= で受け取る。
import { PASSAGE_LENGTH, SIDES, TOWN_HALF } from "../src/layout.ts";
import { paths } from "./paths.mjs";
import { allAreas } from "./areas.mjs";

export const checks = {
  files: [paths.areas, paths.areaSizes, paths.layout, paths.walls, paths.drawing, paths.settling, paths.build,
    paths.driving, paths.onFoot, paths.homes, paths.residents, paths.map, paths.scenery, paths.tourBus],
  suites: allAreas.filter(({ side, beyond }) => side && !beyond)
    .map(({ id }) => ({ name: `world-${id}`, file: "world", hash: `#to=${id}` })),
};

// 草原の広さが変わっても確かめられるよう、草原の端からの距離で決める
const INSIDE = TOWN_HALF - 7;
const HOME = TOWN_HALF - 6;
const HALFWAY = TOWN_HALF + PASSAGE_LENGTH / 2;
const FAR = TOWN_HALF + PASSAGE_LENGTH + 12;

export default async function ({ adv, check, down, ev, ok, shot, tap, up }) {
  const { id, name, side } = await ev("(()=>{const to=new URLSearchParams(location.hash.slice(1)).get('to');const {id,name,side}=game.areas.find(a=>a.id===to);return {id,name,side}})()");
  const calm = "game.views.forEach(v=>v.traffic.cars.length=0)";
  const here = () => ev("game.area.id");
  const state = (rider) => (rider ? "game.cars[0].state" : "game.characters[game.active].position");

  // 着いた知らせは、進んでいる間に出て、ほかの案内に替わることもある
  let told = [];

  /** 前へ進むキーを押し続け、中心線の上を along まで進む。行きは outward が 1、帰りは -1。 */
  async function travel(side, along, sign, rider) {
    const { x, z } = SIDES[side];
    // 視点を後ろに置くと、前へのキーが進む向きになる
    const yaw = Math.atan2(-x * sign, -z * sign);
    await ev(`game.view.yaw=${yaw}`);
    if (!rider) await down("ShiftLeft", "Shift");
    await down("KeyW", "w");
    let done = false;
    told = [];
    for (let i = 0; i < 60 && !done; i++) {
      await adv(0.5);
      told.push(await ev("document.getElementById('toast').hidden?'':document.getElementById('toast').textContent"));
      done = await ev(`(${state(rider)}.x*${x}+${state(rider)}.z*${z}-${along})*${sign}>0`);
    }
    await up("KeyW", "w");
    if (!rider) await up("ShiftLeft", "Shift");
    return done;
  }

  await ev(calm);
  const { x, z, at } = SIDES[side];
  const start = { x: x * INSIDE + Math.abs(z) * at, z: z * INSIDE + Math.abs(x) * at };

  for (const party of [false, true]) {
    // 走り抜けた先で始まった依頼は、エリアを出ても続くので、案内が混ざらないようにやめておく
    await ev("game.board.wait()");
    const label = party ? "仲間を連れて" : "1人で歩いて";
    await ev(`(()=>{if(game.together!==${party})document.getElementById('gather').click();
      game.characters.forEach((c,i)=>c.position.set(${start.x}+(i?${Math.abs(z)}*(i-2)*1:0),0,${start.z}+(i?${Math.abs(x)}*(i-2)*1:0)));game.view.target=null})()`);
    check(`${name}へ${label}行ける`, (await travel(side, FAR, 1, false)) && (await here()) === id, await here());
    // 1秒では読めない。近くのバス停の案内や、お祭りの案内に、すぐ替わらないことも確かめる
    const seconds = told.filter((text) => text.includes(`${name}に着いた`)).length / 2;
    check(`${name}に着いたことを、2秒以上知らせる（${label}、${seconds}秒）`, seconds >= 2);
    await ok(`${name}の依頼を案内する（${label}）`, `document.getElementById('mission-title').textContent.includes(game.areas.find(a=>a.id==='${id}').missions[0].title)`);
    if (party) await ok(`${name}に仲間もそろっている`, `game.characters.every(c=>c.position.distanceTo(game.characters[game.active].position)<6)`);
    else await shot(`${id}-walk`);
    check(`${name}から${label}戻れる`, (await travel(side, HOME, -1, false)) && (await here()) === "meadow", await here());
  }

  await ev(`(()=>{game.together&&document.getElementById('gather').click();
    Object.assign(game.cars[0].state,{x:${start.x},z:${start.z},heading:${Math.atan2(x, z)},speed:0,steer:0});
    const s=game.cars[0].state;game.characters[game.active].position.set(s.x+Math.cos(s.heading)*1.4,0,s.z-Math.sin(s.heading)*1.4);game.view.target=null})()`);
  await adv(0.1);
  await tap("KeyE", "e");
  await adv(0.8);
  await ok(`${name}へ行く車に乗れる`, "game.driving===0");
  const there = await travel(side, HALFWAY, 1, true);
  await shot(`${id}-passage`);
  check(`${name}へ車で行ける`, there && (await travel(side, FAR, 1, true)) && (await here()) === id, await here());
  await ev(`Object.assign(game.cars[0].state,{heading:${Math.atan2(-x, -z)},speed:0,steer:0})`);
  check(`${name}から車で戻れる`, (await travel(side, HOME, -1, true)) && (await here()) === "meadow", await here());
  await down("Space", " ");
  await adv(1.5);
  await up("Space", " ");
  await tap("KeyE", "e");
  await adv(0.5);
  await ok(`${name}から戻った車を降りられる`, "game.driving===-1");

  await ev("game.characters[game.active].position.set(0,0,0);game.view.target=null");
  await adv(0.2);
  await ok("遠いエリアは、簡略な形になって止まる", "game.views.slice(1).every(v=>!v.detail.visible&&v.far.visible&&!v.movers.visible)");
  await ev("document.getElementById('map').click()");
  await adv(0.1);
  await shot("wide-map");
  await ev("document.getElementById('map').click()");
}
