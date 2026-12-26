// お祭り広場の遊び。旗めぐりレースを車で開始から報酬まで走り、風船あつめも最後まで回る。
import { areaChecks } from "../../../e2e/areas.mjs";

export const checks = areaChecks("festival");

export default async function ({ adv, ev, go, ok, shot, tap }) {
  await ok("お祭り広場から始まる", "game.area.id==='festival'");
  await ev("game.traffic.cars.length=0");
  const missions = await ev("game.area.missions.map(({start,stages})=>({start,stages:stages.map(s=>s.targets)}))");
  const [race, balloons] = missions;
  const flags = race.stages[0];
  const laps = [...flags, ...flags];
  const walkTo = async ({ x, z }) => {
    await go(x, z);
    await adv(0.1);
  };
  const driveTo = async ({ x, z, heading }) => {
    await ev(`Object.assign(game.cars[game.driving].state,{x:${x},z:${z},heading:${heading},speed:0,steer:0})`);
    await adv(0.1);
  };
  const next = "game.board.targets[0]";
  const nextIs = ({ x, z }) => `Math.hypot(${next}.x-(${x}),${next}.z-(${z}))<0.01`;

  await walkTo(race.start);
  await ok("旗めぐりレースが始まる", "game.board.active&&document.getElementById('mission-title').textContent.includes('旗めぐり')");
  await ok("歩いているときは、車に乗るよう案内する", "document.getElementById('mission-text').textContent.includes('車に乗ろう')");
  await walkTo(flags[0]);
  await ok("歩いて旗に触れても進まない", nextIs(flags[0]));

  const car = await ev(`(()=>{const d=game.cars.map(c=>c.distanceTo({x:${race.start.x},z:${race.start.z}}));return d.indexOf(Math.min(...d))})()`);
  await ok("開始地点のそばに車がある", `game.cars[${car}].distanceTo({x:${race.start.x},z:${race.start.z}})<6`);
  await ev(`(()=>{const [p]=game.cars[${car}].exits();game.characters[game.active].position.set(p.x,0,p.z)})()`);
  await adv(0.3);
  await tap("KeyE", "e");
  await adv(0.8);
  await ok("その車に乗れる", `game.driving===${car}`);
  await ev("Object.assign(game.view,{yaw:Math.PI*0.9,pitch:0.3,distance:5,target:null})");
  await adv(1);
  await shot("1start");

  await driveTo(flags[2]);
  await ok("順番を飛ばした旗は取れない", nextIs(flags[0]));
  await driveTo({ ...flags[0], x: flags[0].x - Math.sin(flags[0].heading) * 9, z: flags[0].z - Math.cos(flags[0].heading) * 9 });
  await ev(`Object.assign(game.view,{yaw:${flags[0].heading + Math.PI},pitch:0.25,distance:5,target:null})`);
  await adv(0.2);
  await shot("2gate");

  for (const [i, flag] of laps.slice(0, -1).entries()) {
    await driveTo(flag);
    if (i === flags.length - 1) await ok("1周すると2周目に入る", "game.board.active&&game.board.text.startsWith('2/2周目')");
  }
  await ok("残るはゴールの旗だけ", "game.board.targets.length===1");
  const money = await ev("game.board.money");
  await driveTo(laps.at(-1));
  await ok("ゴールすると報酬がもらえる", `game.board.money>=${money}+250&&!game.board.active`);
  await tap("KeyE", "e");
  await adv(0.8);
  await ok("車を降りられる", "game.driving===-1");

  await ok("次は風船あつめ", "document.getElementById('mission-title').textContent.includes('風船')");
  await walkTo(balloons.start);
  await ok("風船あつめが始まる", "game.board.active");
  await ev("Object.assign(game.view,{yaw:0.9,pitch:0.3,distance:6,target:null})");
  await adv(0.3);
  await shot("3balloons");
  for (const balloon of balloons.stages[0]) await walkTo(balloon);
  await ok("風船を8こあつめると、返しに行く", "game.board.stageIndex===1");
  const before = await ev("game.board.money");
  await walkTo(balloons.stages[1][0]);
  await ok("風船屋さんに返すと報酬がもらえる", `game.board.money>=${before}+180&&!game.board.active`);
}
