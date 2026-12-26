// 草むしり検定の5級を開始から合格まで行い、干し草はこびも最後まで回る。
import { areaChecks } from "../../../e2e/areas.mjs";

export const checks = areaChecks("field");

export default async function ({ adv, ev, go, ok, shot, tap }) {
  await ok("野原から始まる", "game.area.id==='field'");
  await ev("game.traffic.cars.length=0");
  const missions = await ev("game.area.missions.map(({start,stages})=>({start,stages:stages.map(s=>s.targets)}))");
  const spot = async ({ x, z }) => {
    await go(x, z);
    await adv(0.1);
  };
  const title = "document.getElementById('mission-title').textContent";
  const text = "document.getElementById('mission-text').textContent";
  /** 今生えている草のうち、金色があれば金色を、なければ最初の1本。 */
  const nextWeed = () => ev("game.board.targets.find(t=>t.kind==='goldgrass')??game.board.targets[0]");

  await spot(missions[0].start);
  await ok("草むしり検定が始まる", `game.board.active&&${title}.includes('草むしり検定')`);
  await ok("抜ける草が12本生える", "game.board.targets.length===12");
  await ev("Object.assign(game.view,{yaw:0.1,pitch:0.4,distance:6,target:null})");
  await adv(0.3);
  await shot("1start");

  const first = await nextWeed();
  await spot(first);
  await ok("抜くと本数が増える", `${text}.includes('1/8本')`);
  await ok("新しい草が生えて、12本のまま",
    `game.board.targets.length===12&&!game.board.targets.some(t=>t.x===${first.x}&&t.z===${first.z})`);
  for (let i = 0; i < 6; i++) await spot(await nextWeed());
  await ok("続けて抜くと本数が増える", `${text}.includes('7/8本')`);
  await adv(0.3);
  await shot("2picked");

  const weed = await nextWeed();
  await ev(`Object.assign(game.cars[0].state,{x:${weed.x},z:${weed.z + 3},heading:${Math.PI},speed:0,steer:0})`);
  await go(weed.x + 1.4, weed.z + 3);
  await adv(0.1);
  await tap("KeyE", "e");
  await adv(0.8);
  await ev(`Object.assign(game.cars[0].state,{x:${weed.x},z:${weed.z},speed:0})`);
  await adv(0.1);
  await ok("車では草が抜けない", `game.driving===0&&${text}.includes('車を降りて')&&game.board.targets.some(t=>t.x===${weed.x}&&t.z===${weed.z})`);
  await tap("KeyE", "e");
  await adv(0.8);
  await ok("車を降りられる", "game.driving===-1");

  // 車を草の上に残すと、近づけない
  await ev("game.cars[0].state.z+=6");
  const before = await ev("game.board.money");
  await spot(await nextWeed());
  await ok("8本抜くと5級に合格して、抜いた分と祝い金がもらえる", `!game.board.active&&game.board.money>=${before}+100+8*8+100&&game.board.wallet.rank===1`);
  await ok("次は干し草はこび", `${title}.includes('干し草')`);
  await shot("3result");

  await spot(missions[1].start);
  for (const hay of missions[1].stages[0]) await spot(hay);
  await ok("干し草を集めると届け先が出る", "game.board.stageIndex===1");
  const carried = await ev("game.board.money");
  await spot(missions[1].stages[1][0]);
  await ok("風車へ届けると報酬がもらえる", `game.board.money>=${carried}+190&&!game.board.active`);

  await ev("(()=>{const {x,z}=game.area.center;game.characters[game.active].position.set(x,0,z+6);Object.assign(game.view,{yaw:0.2,pitch:0.22,distance:8,target:null})})()");
  await adv(0.3);
  await shot("4view");
}
