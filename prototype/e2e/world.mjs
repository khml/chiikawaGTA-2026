// エリアの行き来。車、徒歩、仲間連れのそれぞれで、草原から出て戻る。相手のエリアは #to= で受け取る。
import { SIDES } from "../src/layout.js";

const FAR = 62;

export default async function ({ adv, check, down, ev, ok, shot, tap, up }) {
  const { id, name, side } = await ev("(()=>{const to=new URLSearchParams(location.hash.slice(1)).get('to');const {id,name,side}=game.areas.find(a=>a.id===to);return {id,name,side}})()");
  const calm = "game.views.forEach(v=>v.traffic.cars.length=0)";
  const here = () => ev("game.area.id");
  const state = (rider) => (rider ? "game.cars[0].state" : "game.characters[game.active].position");

  /** 前へ進むキーを押し続け、中心線の上を along まで進む。行きは outward が 1、帰りは -1。 */
  async function travel(side, along, sign, rider) {
    const { x, z } = SIDES[side];
    // 視点を後ろに置くと、前へのキーが進む向きになる
    const yaw = Math.atan2(-x * sign, -z * sign);
    await ev(`game.view.yaw=${yaw}`);
    if (!rider) await down("ShiftLeft", "Shift");
    await down("KeyW", "w");
    let done = false;
    for (let i = 0; i < 60 && !done; i++) {
      await adv(0.5);
      done = await ev(`(${state(rider)}.x*${x}+${state(rider)}.z*${z}-${along})*${sign}>0`);
    }
    await up("KeyW", "w");
    if (!rider) await up("ShiftLeft", "Shift");
    return done;
  }

  await ev(calm);
  const { x, z, at } = SIDES[side];
  const start = { x: x * 23 + Math.abs(z) * at, z: z * 23 + Math.abs(x) * at };

  for (const party of [false, true]) {
    // 走り抜けた先で始まった依頼は、エリアを出ても続くので、案内が混ざらないようにやめておく
    await ev("game.board.wait()");
    const label = party ? "仲間を連れて" : "1人で歩いて";
    await ev(`(()=>{if(game.together!==${party})document.getElementById('gather').click();
      game.characters.forEach((c,i)=>c.position.set(${start.x}+(i?${Math.abs(z)}*(i-2)*1:0),0,${start.z}+(i?${Math.abs(x)}*(i-2)*1:0)));game.view.target=null})()`);
    check(`${name}へ${label}行ける`, (await travel(side, FAR, 1, false)) && (await here()) === id, await here());
    await ok(`${name}に着いたことを知らせる（${label}）`, `document.getElementById('toast').textContent.includes('${name}')`);
    await ok(`${name}の依頼を案内する（${label}）`, `document.getElementById('mission-title').textContent.includes(game.areas.find(a=>a.id==='${id}').missions[0].title)`);
    if (party) await ok(`${name}に仲間もそろっている`, `game.characters.every(c=>c.position.distanceTo(game.characters[game.active].position)<6)`);
    else await shot(`${id}-walk`);
    check(`${name}から${label}戻れる`, (await travel(side, 24, -1, false)) && (await here()) === "meadow", await here());
  }

  await ev(`(()=>{game.together&&document.getElementById('gather').click();
    Object.assign(game.cars[0].state,{x:${start.x},z:${start.z},heading:${Math.atan2(x, z)},speed:0,steer:0});
    const s=game.cars[0].state;game.characters[game.active].position.set(s.x+Math.cos(s.heading)*1.4,0,s.z-Math.sin(s.heading)*1.4);game.view.target=null})()`);
  await adv(0.1);
  await tap("KeyE", "e");
  await adv(0.8);
  await ok(`${name}へ行く車に乗れる`, "game.driving===0");
  const there = await travel(side, 40, 1, true);
  await shot(`${id}-passage`);
  check(`${name}へ車で行ける`, there && (await travel(side, FAR, 1, true)) && (await here()) === id, await here());
  await ev(`Object.assign(game.cars[0].state,{heading:${Math.atan2(-x, -z)},speed:0,steer:0})`);
  check(`${name}から車で戻れる`, (await travel(side, 24, -1, true)) && (await here()) === "meadow", await here());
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
