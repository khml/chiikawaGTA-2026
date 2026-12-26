// 貝もぐりと小島の宝さがしを、キー（PC）かタッチ（スマートフォン）の操作だけで、開始の光から報酬まで遊び切る。
import { islet } from "../src/areas/beach/area.ts";
import { LEVELS } from "../src/quality.ts";
import { BASELINE, GROWTH } from "./budget.mjs";
import { createPilot } from "./pilot.mjs";
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.pilot, paths.character, paths.sheet, paths.actions, paths.onFoot, paths.screens, paths.water,
    paths.action, paths.beach, paths.waterProps, paths.sea],
  suites: byScreen("sea-play", [undefined, PHONES[0], PHONES[2]], { prefix: "sea-play-beach", hash: "#area=beach" }),
};

const SPARE = 0.3;

export default async function (tools) {
  const { adv, check, draw, ev, look, ok, phone, shot } = tools;
  const pilot = createPilot(tools);
  const label = () => ev("document.getElementById('jump').textContent");
  const targets = () => ev("game.board.targets.map(({x,z,kind})=>({x,z,kind}))");
  const me = "game.characters[game.active]";
  const center = await ev("({x:game.area.center.x,z:game.area.center.z})");
  /** 昼の順番を進める代わりに、その依頼を次に出す。 */
  const offer = (title) => ev(`(()=>{const b=game.board;b.index=b.missions.findIndex(m=>m.title==='${title}');b.wait();return b.mission.start})()`);

  const fits = async (name) => {
    const bad = await ev(`['mission','mission-title','mission-text','mission-line','mission-next','timer','toast','jump'].filter(id=>{const e=document.getElementById(id);if(!e)return false;
      const r=e.getBoundingClientRect();return r.width&&(r.left<0||r.right>innerWidth+.5||r.top<0||r.bottom>innerHeight+.5||e.scrollWidth>e.clientWidth+1)}).join()`);
    check(`${name}の文字が画面に収まる`, !bad, bad);
  };
  /** 依頼の間だけ出る印も数える。budget は依頼を始めないので、ここで測る。 */
  const measure = async (name) => {
    const level = await ev("game.quality.level");
    await ev(`game.quality.level=${LEVELS.length - 1};game.quality.apply(${JSON.stringify(LEVELS[0])})`);
    await adv(0.1);
    await draw();
    const ratio = (await ev("game.drawn.triangles")) / BASELINE;
    check(`${name}に描く三角形が、元の草原の${GROWTH}倍以下（${ratio.toFixed(2)}倍）`, ratio <= GROWTH);
    console.log(`  ${name}: ${ratio.toFixed(2)}倍`);
    await ev(`game.quality.level=${level};game.quality.apply(${JSON.stringify(LEVELS)}[${level}])`);
  };
  const both = async (name) => {
    for (const [time, clock] of [["day", 0], ["night", 300]]) {
      await ev(`game.clock.set(${clock})`);
      await adv(0.1);
      await shot(`${name}-${time}`);
    }
    await ev("game.clock.set(0)");
    await adv(0.1);
  };
  const near = (list, from) => [...list].sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[0];

  await ev("game.views.forEach(v=>v.traffic.cars.length=0);game.clock.set(0)");

  await pilot.go(await offer("貝もぐり"), { until: "game.board.active" });
  await ok("貝もぐりが、開始の光に入ると始まる", "game.board.active&&game.board.mission.title==='貝もぐり'");
  check("泡から離れていると、ジャンプのボタンのまま", (await label()) === "ジャンプ");
  await fits("貝もぐりの始め");
  const { reward, seconds } = await ev("({reward:game.board.mission.reward,seconds:game.board.seconds})");
  let before = await ev("game.board.money");
  let left = 0;
  for (let count = 8; count > 0; count--) {
    const spot = near(await targets(), await pilot.state());
    const arrived = await pilot.go(spot, { reach: 0.6, swim: true });
    await adv(0.1);
    if (count === 8) {
      check("泡の上では、ボタンが「もぐる」に替わる", arrived && (await label()) === "もぐる", await label());
      await fits("泡の上");
      const back = await ev("({...game.view,target:null})");
      await look(Math.PI, 0.42, phone ? 7 : 5.5);
      await measure("貝もぐりの間");
      await both("1bubbles");
      await look(back.yaw, back.pitch, back.distance);
    }
    const time = await ev("game.board.timeLeft");
    await pilot.tapJump();
    await adv(0.35);
    if (count === 8) await shot("2dive");
    await adv(0.45);
    if (count === 8) await ok("もぐると、体が水の中に隠れる", `${me}.dive>0.3&&${me}.position.y<-1.2`);
    await adv(1);
    left = time - 1.8;
    const now = await ev("({active:game.board.active,left:game.board.targets.length})");
    check(`${9 - count}こめの貝を拾って、浮かび上がる`, count === 1 ? !now.active : now.left === count - 1, JSON.stringify(now));
    if (count === 8) await ok("浮かび上がると、また水面にいる", `${me}.dive===0&&${me}.position.y>-0.7`);
  }
  await ok("8こ集めると、報酬がもらえる", `!game.board.active&&game.board.money>=${before + reward}`);
  check(`3割以上の時間を余らせて終えられる（残り${left.toFixed(0)}秒／${seconds}秒）`, left / seconds >= SPARE);
  console.log(`  貝もぐり: 残り${left.toFixed(0)}秒／${seconds}秒`);

  const start = await offer("小島の宝さがし");
  await pilot.go(start, { until: "game.board.active", swim: true });
  await ok("小島の宝さがしが、開始の光に入ると始まり、時間の制限がない", "game.board.active&&game.board.mission.title==='小島の宝さがし'&&game.board.timeLeft===Infinity");
  await adv(0.2);
  await ok("地図の手がかりが、文に出る", "/(ヤシの木|岩|赤い花)のそば/.test(document.getElementById('mission-text').textContent)");
  await fits("宝さがしの始め");
  before = await ev("game.board.money");
  const treasure = await ev("(({x,z})=>({x,z}))(game.board.play.treasure)");
  const wrong = near((await targets()).filter(({ x }) => x !== treasure.x), { x: center.x + islet.x, z: center.z });
  check("泳いで小島へ渡り、歩いて上がれる", await pilot.go(wrong, { reach: 0.5, swim: true }) && (await ev(`${me}.depth===0&&${me}.position.y===0`)));
  await adv(1.6);
  await ok("外れを掘ると、印が1つ消えて続く", "game.board.active&&game.board.targets.length===2&&document.getElementById('toast').textContent.includes('からっぽ')");
  await fits("外れを掘った後");
  await pilot.go({ x: center.x + islet.x, z: center.z + islet.z - 1.6 }, { reach: 0.4, swim: true });
  await look(0, 0.5, phone ? 7 : 5.5);
  await look(Math.PI, 0.5, phone ? 7 : 5.5);
  await measure("小島の宝さがしの間");
  await both("3islet");
  await pilot.go(treasure, { reach: 0.4, swim: true });
  await adv(1.4);
  await ok("地図の場所を掘ると、宝箱が出る", "game.board.targets.length===1&&game.board.targets[0].kind==='treasure'");
  await look(Math.PI, 0.45, 5);
  await both("4chest");
  await adv(1.6);
  await ok("宝を見つけると、報酬がもらえる", `!game.board.active&&game.board.money>=${before}+300`);

  check("小島から、泳いで浜へ戻れる", await pilot.go(start, { reach: 0.6, swim: true }) && (await ev(`${me}.depth===0`)));
  // 浜から見て、小島に気付けること
  await look(Math.PI + 0.6, 0.24, phone ? 6.5 : 5);
  await both("5from-beach");
}
