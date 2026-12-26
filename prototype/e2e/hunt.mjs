// 討伐を、キー（PC）かタッチ（スマートフォン）の操作だけで、受けて、つついて、報酬まで行う。
import { tactic } from "./hunter.mjs";
import { createPilot } from "./pilot.mjs";
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.pilot, paths.walls, paths.actions, paths.errands, paths.action, paths.hunt, paths.hunter, paths.hunting,
    paths.quests],
  suites: byScreen("hunt", [undefined, ...PHONES], { hash: "#area=field" }),
};

const TITLE = "怖いやつの討伐";

export default async function (tools) {
  const { adv, check, ev, ok, phone, shot, tap } = tools;
  const pilot = createPilot(tools);
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  const start = await ev(`game.board.missions&&game.areas.flatMap(a=>a.missions).find(m=>m.title==='${TITLE}').start`);
  const label = () => ev("document.getElementById('jump').textContent");
  const ask = "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('依頼をきく')";
  const now = () => ev(`(()=>{const p=game.characters[game.active].position,b=game.board;return {x:p.x,z:p.z,yaw:game.view.yaw,active:b.active,
    foes:(b.play?.targets??[]).map(({x,z,look,state,age})=>({x,z,look,state,age}))}})()`);

  async function accept() {
    // 何回終えていても、キメラや旗めぐりではなく、討伐を受ける
    await ev("game.board.offers.get('explorer').turn=0");
    await pilot.go(start, { until: ask });
    await pilot.use();
    await adv(0.2);
  }

  const seen = new Set();
  /** 相手の動きが見分けられる場面を、1度ずつ撮る。 */
  async function record({ x: meX, z: meZ, foes }) {
    for (const { x, z, look, state, age } of foes) {
      const scene = `${look}-${state}`;
      // 遠いと、動きが写真で見分けられない
      if (seen.has(scene) || age < 0.12 || Math.hypot(x - meX, z - meZ) > 3.5 || !["snout-aim", "snout-strike", "stripes-hop", "stripes-ready"].includes(scene)) continue;
      seen.add(scene);
      await shot(scene);
    }
  }

  /** 操作だけで追い払う。終わるまでの秒数を返す。 */
  async function fight() {
    let seconds = 0;
    for (; seconds < 150; seconds += 0.1) {
      const me = await now();
      if (!me.active) break;
      await record(me);
      const { way, poke } = tactic(me.foes, me);
      const turn = way && Math.atan2(way.x, way.z) - me.yaw - Math.PI;
      await pilot.walk(way ? Math.atan2(Math.sin(turn), Math.cos(turn)) : null);
      if (poke) await pilot.tapJump();
      await adv(0.1);
    }
    await pilot.release();
    return seconds;
  }

  check("ふだんは、ジャンプのボタンのまま", (await label()) === "ジャンプ");
  await ok("討伐を受けていないとき、相手はいない", "!game.board.play?.foes");
  await accept();
  await ok("探検家から討伐を受けられる", `game.board.active&&game.board.mission.title==='${TITLE}'`);
  await adv(0.3);
  check("討伐の間は、ジャンプのボタンが「つつく」に替わる", (await label()) === "つつく", await label());
  if (phone) {
    const over = await ev(`(()=>{const box=id=>{const e=document.getElementById(id);if(!e||!e.offsetWidth)return null;const r=e.getBoundingClientRect();return{id,l:r.left,t:r.top,r:r.right,b:r.bottom}};
      const jump=box('jump');return ['mission','side','who-button','menu-button','stick','prompt','guide','toast','quit'].map(box).filter(b=>b&&b.l<jump.r-1&&b.r>jump.l+1&&b.t<jump.b-1&&b.b>jump.t+1).map(b=>b.id)})()`);
    check("「つつく」が、ほかの部品と重ならない", !over.length, over.join());
    await ok("「つつく」が、画面の中に収まる", "(()=>{const r=document.getElementById('jump').getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&document.getElementById('jump').scrollWidth<=r.width})()");
  }
  await shot("1start");

  const money = await ev("game.board.money");
  const alone = await fight();
  await ok("操作だけで追い払って、報酬をもらえる", `!game.board.active&&game.board.money>=${money + 300}&&document.getElementById('toast').textContent.includes('成功')`);
  console.log(`  1人で${alone.toFixed(0)}秒`);
  await adv(0.2);
  check("終わると、ジャンプのボタンに戻る", (await label()) === "ジャンプ");
  await shot("5end");

  await accept();
  const rich = await ev("game.board.money");
  // 広場の真ん中で何もしない
  await pilot.go((await ev("game.board.stage.targets"))[0], { reach: 1 });
  let fell = false;
  for (let i = 0; i < 600 && (await now()).active; i++) {
    await adv(0.1);
    if (!fell && (await ev("game.characters[game.active].tumbling>0.3"))) {
      fell = true;
      await shot("6fall");
    }
  }
  check("当たると、しりもちをつく", fell);
  await ok("3回当たると終わり、お金は減らない",
    `!game.board.active&&game.board.money===${rich}&&document.getElementById('toast').textContent.includes('しりもち')`);
  await accept();
  await ok("探検家に話しかけて、すぐやり直せる", `game.board.active&&game.board.mission.title==='${TITLE}'`);

  await ev("document.getElementById('gather').click()");
  await ok("仲間を呼んでいる", "game.together");
  await adv(2);
  await shot("7together");
  // 仲間が道をふさぐので、鼻をよけきれないことがある。人と同じく、終わったら受け直す
  let helped = await fight();
  for (let again = 0; again < 2 && (await ev(`game.board.money===${rich}`)); again++) {
    await accept();
    helped = await fight();
  }
  await ok("仲間を呼んだときも、終えられる", `!game.board.active&&game.board.money>${rich}`);
  console.log(`  仲間と${helped.toFixed(0)}秒`);
  if (!phone) {
    await tap("Space", " ");
    await adv(0.1);
    await ok("終わったあとは、スペースで跳べる", "game.characters[game.active].position.y>0");
  }
}
