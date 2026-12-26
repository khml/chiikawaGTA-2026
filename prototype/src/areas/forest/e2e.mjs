// 大きな森の遊び。かくれんぼを開始から報酬まで行い、ラーメンの出前も最後まで回る。
import { areaChecks } from "../../../e2e/areas.mjs";

export const checks = areaChecks("forest");

export default async function ({ adv, ev, go, look, ok, put, shot, tap }) {
  await ok("大きな森から始まる", "game.area.id==='forest'");
  await ev("game.traffic.cars.length=0");
  const { missions, center } = await ev(`({center:game.area.center,
    missions:game.area.missions.map(({start,stages})=>({start,stages:stages.map(s=>s.targets)}))})`);
  const [seek, delivery] = missions;
  const hidden = seek.stages[0];
  const spot = async ({ x, z }) => {
    await go(x, z);
    await adv(0.1);
  };
  const viewFrom = async (x, z, { yaw, pitch, distance }) => {
    await go(center.x + x, center.z + z);
    await look(yaw, pitch, distance, 0.3);
  };

  await viewFrom(16, 1, { yaw: 1.57, pitch: 0.22, distance: 8 });
  await shot("1forest");

  await spot(seek.start);
  await ok("かくれんぼが始まる", "game.board.active&&document.getElementById('mission-title').textContent.includes('かくれんぼ')");
  await ok("隠れている場所は、地図と距離と光で案内しない",
    "game.board.targets.length===5&&game.board.targets.every(t=>t.hidden)&&!/\\d+m/.test(document.getElementById('mission-text').textContent)");

  // 車が入れる向きに開けている、きのこの裏の子で確かめる
  const nearby = hidden[3];
  await put(nearby.x - 0.2, nearby.z + 1.2, Math.PI);
  await go(nearby.x - 1.6, nearby.z + 1.2);
  await adv(0.1);
  await tap("KeyE", "e");
  await adv(0.5);
  await ok("隠れ場所のそばまで車で来ている", `game.driving===0&&Math.hypot(game.cars[0].state.x-(${nearby.x}),game.cars[0].state.z-(${nearby.z}))<1.6`);
  await ok("車に乗ったままでは見つからない", "game.board.targets.length===5&&document.getElementById('mission-text').textContent.includes('車を降りて')");
  await tap("KeyE", "e");
  await adv(0.5);
  await ev(`Object.assign(game.cars[0].state,{x:${center.x + 14},z:${center.z + 1},speed:0})`);

  await spot(nearby);
  await ok("降りて歩くと見つかり、残りの人数を知らせる",
    "game.board.targets.length===4&&document.getElementById('toast').textContent.includes('みつけた！ あと4人')");

  await spot({ x: hidden[0].x + 3, z: hidden[0].z });
  await ok("近くまで来ると、手がかりで分かる", "document.getElementById('mission-text').textContent.includes('かなり近い')");
  await ev("Object.assign(game.view,{yaw:2.5,pitch:0.45,distance:6,target:null})");
  await adv(0.3);
  await shot("2peek");

  for (const child of hidden.slice(0, 3)) await spot(child);
  await ok("4人見つけると、残りは1人", "game.board.active&&game.board.targets.length===1");
  await spot(hidden[4]);
  await ok("5人目を見つけると成功して、報酬がもらえる", "game.board.money>=250&&!game.board.active");

  await spot(delivery.start);
  await adv(0.3);
  await tap("KeyE", "e");
  await adv(0.3);
  // 選ぶ画面の1番目が出前
  await tap("Digit1", "1");
  await adv(0.3);
  await ok("料理番の前のカウンターで、ラーメンの出前を受け取れる",
    "game.board.active&&document.getElementById('mission-title').textContent.includes('ラーメン出前')");
  await viewFrom(9, 2.2, { yaw: 0.65, pitch: 0.25, distance: 4 });
  await shot("3ramen");
  const before = await ev("game.board.money");
  for (const house of delivery.stages[0]) await spot(house);
  await ok("3軒に届けると報酬がもらえる", `game.board.money>=${before}+200`);

  await viewFrom(-11, 1, { yaw: 1.57, pitch: 0.1, distance: 5 });
  await shot("4sphinx");
}
