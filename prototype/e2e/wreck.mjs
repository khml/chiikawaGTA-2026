// 町の車の傷み。旗めぐりレースの途中で町の車を壊しても、レースを最後まで終えられる。
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.walls, paths.frames, paths.driving, paths.streets, paths.tuning, paths.sight, paths.bodies,
    paths.impacts],
  suites: [{ name: "wreck", hash: "#area=festival" }],
};

export default async function ({ adv, check, ev, go, ok, phone, shot, tap, together }) {
  await together();
  await ok("お祭り広場から始まる", "game.area.id==='festival'");
  const [race] = await ev("game.area.missions.map(({start,stages})=>({start,flags:stages[0].targets}))");
  const laps = [...race.flags, ...race.flags];
  const driveTo = async ({ x, z, heading }) => {
    await ev(`Object.assign(game.cars[game.driving].state,{x:${x},z:${z},heading:${heading},speed:0,steer:0})`);
    await adv(0.1);
  };

  await go(race.start.x, race.start.z);
  await adv(0.2);
  const car = await ev(`(()=>{const d=game.cars.map(c=>c.distanceTo({x:${race.start.x},z:${race.start.z}}));return d.indexOf(Math.min(...d))})()`);
  await ev(`(()=>{const [p]=game.cars[${car}].exits();game.characters[game.active].position.set(p.x,0,p.z)})()`);
  await adv(0.3);
  await tap("KeyE", "e");
  await adv(0.8);
  await ok("車に乗ってレースを始める", `game.driving===${car}&&game.board.active`);
  for (const flag of laps.slice(0, 3)) await driveTo(flag);

  // 町の車の後ろから、最高速でぶつかる
  await ev(`(()=>{const t=game.traffic.cars[0];window.victim=t;t.damage.amount=99;
    const f={x:Math.sin(t.heading),z:Math.cos(t.heading)};
    Object.assign(game.cars[game.driving].state,{x:t.x-f.x*3,z:t.z-f.z*3,heading:t.heading,speed:8,steer:0})})()`);
  await adv(0.3);
  await ok("ぶつけた町の車が傷みきる", "window.victim.damage.wrecked");
  await ev(`Object.assign(game.cars[game.driving].state,{x:game.cars[game.driving].state.x-Math.sin(window.victim.heading)*2,
    z:game.cars[game.driving].state.z-Math.cos(window.victim.heading)*2,speed:0})`);
  await adv(8);
  await ok("傷みきった町の車は道の脇に止まる", "window.victim.speed===0&&window.victim.damage.wrecked&&game.traffic.clearsPaths(window.victim)");
  if (!phone) {
    // 壊れた車が画面に入るように、すぐ後ろへ寄せて見る
    await ev(`(()=>{const v=window.victim,c=game.cars[game.driving].state;
      Object.assign(c,{x:v.x-Math.sin(v.heading)*4.5,z:v.z-Math.cos(v.heading)*4.5,heading:v.heading,speed:0});
      Object.assign(game.view,{yaw:v.heading+Math.PI+.5,pitch:.45,distance:5,target:null})})()`);
    await adv(1.5);
    await shot("wreck-town-car");
  }

  const money = await ev("game.board.money");
  for (const flag of laps.slice(3)) await driveTo(flag);
  await ok("町の車を壊しても、レースをゴールまで終えられる", `!game.board.active&&game.board.money>${money}&&window.victim.damage.wrecked`);
  check("町の車の台数は変わらない", await ev("game.traffic.cars.length===game.area.traffic"));
}
