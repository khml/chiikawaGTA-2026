// 海辺の遊び。貝ひろいを開始から報酬まで行い、うきわのお届けも最後まで回る。
export default async function ({ adv, ev, go, ok, shot }) {
  await ok("海辺から始まる", "game.area.id==='beach'");
  await ev("game.traffic.cars.length=0");
  const missions = await ev("game.area.missions.map(({start,stages})=>({start,stages:stages.map(s=>s.targets)}))");
  const spot = async ({ x, z }) => {
    await go(x, z);
    await adv(0.1);
  };

  await spot(missions[0].start);
  await ok("貝ひろいが始まる", "game.board.active&&document.getElementById('mission-title').textContent.includes('貝ひろい')");
  await ev("Object.assign(game.view,{yaw:-0.3,pitch:0.3,distance:6,target:null})");
  await adv(0.3);
  await shot("1shells");
  for (const shell of missions[0].stages[0].slice(0, 9)) await spot(shell);
  await ok("9こひろうと、残りは1こ", "game.board.targets.length===1");
  await spot(missions[0].stages[0][9]);
  await ok("ぜんぶひろうと報酬がもらえる", "game.board.money>=200&&!game.board.active");
  await ok("次はうきわのお届け", "document.getElementById('mission-title').textContent.includes('うきわ')");

  await spot(missions[1].start);
  await spot(missions[1].stages[0][0]);
  await ok("海の家でうきわを受け取れる", "game.board.stageIndex===1");
  const before = await ev("game.board.money");
  for (const friend of missions[1].stages[1]) await spot(friend);
  await ok("3人に届けると報酬がもらえる", `game.board.money>=${before}+180`);

  await ev("(()=>{const {x,z}=game.area.center;const p=game.area.pier;game.characters[0].position.set(x+p.x,0,z+p.to-2);Object.assign(game.view,{yaw:0.35,pitch:0.2,distance:5,target:null})})()");
  await adv(0.3);
  await shot("2pier");
}
