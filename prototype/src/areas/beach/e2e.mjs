// 海辺の遊び。貝ひろいを開始から報酬まで行い、うきわのお届けも最後まで回る。夜は宝探し。
import { createPilot } from "../../../e2e/pilot.mjs";
import { areaChecks } from "../../../e2e/areas.mjs";

export const checks = areaChecks("beach");

export default async function (tools) {
  const { adv, ev, go, ok, phone, shot } = tools;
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

  await treasureNight(tools, phone ? undefined : createPilot(tools));
}

/**
 * 夜の宝探しを、開始から報酬まで行う。PCではキー操作だけで歩き、掘る場所まで行けることも確かめる。
 * 操縦役はキー専用なので、スマートフォンではキャラを置いて、進み方と文字の収まりを確かめる。
 */
async function treasureNight({ adv, check, ev, go, ok, shot }, pilot) {
  const title = "document.getElementById('mission-title').textContent";
  const text = "document.getElementById('mission-text').textContent";
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  await ok("昼は宝探しを案内しない", `!${title}.includes('宝探し')&&!game.board.mission.night`);
  await ev("game.clock.set(0)");
  await ev("game.characters[game.active].position.set(game.area.center.x,0,game.area.center.z+3)");
  await ev("game.clock.set(300)");
  await adv(0.3);
  await ok("夜になると宝探しを案内する", `game.night===1&&${title}.includes('宝探し')`);

  const moveTo = async (to, options) => {
    if (pilot) return pilot.go(to, options);
    await go(to.x, to.z);
    await adv(0.1);
    return true;
  };
  /** 文字が、画面からはみ出したり、枠の中で切れたりしていないこと。 */
  const fits = async (name) => {
    const bad = await ev(`['mission','mission-title','mission-text','timer','toast'].filter(id=>{const e=document.getElementById(id);
      const r=e.getBoundingClientRect();return r.width&&(r.left<0||r.right>innerWidth+.5||r.top<0||r.bottom>innerHeight+.5||e.scrollWidth>e.clientWidth+1)}).join()`);
    check(`${name}の文字が画面に収まる`, !bad, bad);
  };

  const start = await ev("game.board.mission.start");
  await moveTo(start, { until: "game.board.active" });
  await ok("たき火のそばから始まる", `game.board.active&&${title}.includes('夜の宝探し')`);
  await adv(0.3);
  await ok("しんごうが出る", `/しんごう [●○]{5}/.test(${text})`);
  await ok("埋まった宝は、画面にも地図にも出さない", "game.board.targets.length===0");
  await fits("探している間");
  await ev("Object.assign(game.view,{yaw:-0.5,pitch:0.3,distance:6,target:null})");
  await adv(0.1);
  await shot("3night-start");

  const before = await ev("game.board.money");
  const buried = await ev("game.board.play.buried.map(({x,z})=>({x,z}))");
  for (const [i, treasure] of buried.entries()) {
    const arrived = await moveTo(treasure, { reach: 0.9 });
    if (i === 0) {
      await adv(0.3);
      await ok("宝のそばでは、しんごうが最大になる", `${text}.includes('●●●●●')`);
      await fits("掘っている間");
      await shot("4night-dig");
    }
    await adv(1.2);
    check(`${i + 1}こめの宝を掘り出せる`, arrived && (await ev(`game.board.play?.buried.length===${2 - i}`)), await ev(text));
    if (i === 1) {
      // 写真のために離れるだけ。住人が立っていると着けず、待ち続けると宝探しの時間が切れる
      await moveTo({ x: treasure.x - 1.8, z: treasure.z }, { seconds: 5 });
      await ev("Object.assign(game.view,{yaw:Math.PI,pitch:0.45,distance:5,target:null})");
      await adv(0.3);
      await ok("掘り出した宝箱は見えたまま", "game.board.targets.length===2");
      await shot("5night-chest");
    }
  }
  // 3こめは、少し間を置いてから成功になる
  await adv(2);
  await ok("3つ掘り出すと報酬がもらえる", `!game.board.active&&game.board.money>=${before}+300`);
  await ok("その晩の宝探しは終わり", `!${title}.includes('宝探し')`);
  await fits("成功の");
}
