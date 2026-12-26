// エリアの依頼を、キー（PC）かタッチ（スマートフォン）だけで、開始の光から報酬まで遊び切る。
// 遊んでいる間は、操作部品と案内が重ならず画面に収まることも見張る。
import { createPilot, watchDamage } from "./pilot.mjs";
import { paths } from "./paths.mjs";
import { PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.pilot, paths.missions, paths.driveFeel],
  long: true,
  suites: ["meadow", "beach", "festival", "forest", "field"].flatMap((id) => [undefined, ...PHONES].map((phone) => ({
    name: ["play", id, phone?.join("x")].filter(Boolean).join("-"), file: "play", phone, hash: `#area=${id}`,
  }))),
};

/**
 * 画面に出ている部品を調べ、重なり、はみ出し、出ていないものを window.__bad に貯める。
 * toast は、touch.mjs と同じく、意図して重ねる知らせなので調べない。
 */
const WATCH = `(()=>{window.__bad=new Set();window.__seen=new Set();window.__gas=0;
  document.getElementById("gas").addEventListener("pointerdown",()=>window.__gas++);
  const ids=["mission","help","guide","side","characters","prompt","speed","daynight","turn-left","turn-right","who-button","menu-button","menu","stick","jump","gas","pedal"];
  window.__watch=()=>{
    const driving=game.driving>=0,touch=document.body.classList.contains("touch");
    const scene=(driving?"運転中":"歩き")+(game.board.active?"の依頼中":"");
    window.__seen.add(scene);
    const boxes=ids.map(i=>[i,document.getElementById(i)]).filter(([,e])=>e.getClientRects().length).map(([i,e])=>[i,e.getBoundingClientRect()]);
    const must=["mission","side",...(driving?["speed"]:[]),
      ...(touch?["who-button","menu-button","stick",...(driving?["gas","pedal"]:["jump"])]:["characters","daynight","turn-left","turn-right"])];
    const hidden=touch?["characters","daynight","turn-left","turn-right"]:["who-button","menu-button","menu"];
    for(const [a] of boxes)if(hidden.includes(a))window.__bad.add(scene+"："+a+" が出ている");
    for(const i of must)if(!boxes.some(([a])=>a===i))window.__bad.add(scene+"：" +i+" が出ていない");
    for(const [a,r] of boxes){
      if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)window.__bad.add(scene+"："+a+" はみ出し");
      for(const [b,q] of boxes)if(a<b&&r.left<q.right-.5&&q.left<r.right-.5&&r.top<q.bottom-.5&&q.top<r.bottom-.5)window.__bad.add(scene+"："+a+" と "+b);
    }
  }})()`;

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const quoted = JSON.stringify;

export default async function (tools) {
  const { adv, check, ev, ok, shot } = tools;
  const pilot = createPilot(tools);
  const id = await ev("game.area.id");
  await ev(WATCH);
  const judgeDamage = await watchDamage(tools);
  const mission = () => ev("(({title,start,reward})=>({title,start,reward}))(game.board.mission)");
  const targets = () => ev("game.board.targets.map(({x,z,kind})=>({x,z,kind}))");
  const active = () => ev("game.board.active");
  const money = () => ev("game.board.money");
  const watch = () => ev("window.__watch()");
  const player = () => pilot.state();

  /** いちばん近い車の運転席の横まで歩いて、乗る。 */
  async function board() {
    const me = await player();
    const car = (await ev("game.cars.map(({state:{x,z,heading}})=>({x,z,heading}))")).sort((a, b) => gap(a, me) - gap(b, me))[0];
    await pilot.go({ x: car.x + Math.cos(car.heading) * 1.5, z: car.z - Math.sin(car.heading) * 1.5 },
      // 途中で出会う住人の「依頼をきく」や、町の車の「代わってもらう」では止まらない
      { until: "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('車に乗る')" });
    await watch();
    await pilot.use();
    await adv(0.8);
    await watch();
    await ok("歩いて車まで行き、乗れる", "game.driving>=0");
  }

  /** 開始の光に入る。 */
  async function begin({ title, start }) {
    await watch();
    await shot("1start");
    await pilot.go(start, { until: "game.board.active", lane: true });
    await adv(0.3);
    await watch();
    await ok(`「${title}」が、開始の光に入ると始まる`,
      `game.board.active&&document.getElementById('mission-title').textContent.includes(${quoted(title)})`);
  }

  async function rewarded(before, { reward }) {
    const after = await money();
    check("時間内にやり遂げると、報酬がもらえる", !(await active()) && after >= before + reward,
      `所持金 ${before}→${after}、依頼中=${await active()}、残り${await ev("game.board.timeLeft")}秒、位置 ${quoted(await player())}`);
    // 制限時間の調整に使えるよう、通ったときも余りを出す
    const spare = id === "field" ? `${after - before}円` : `残り約${(after - before - reward) / 2}秒`;
    if (after > before) console.log(`  ${id}${tools.phone ? `-${tools.phone.join("x")}` : ""}: ${spare}`);
    await shot("3goal");
  }

  /** 歩く依頼のエリアでも、車に乗ったときの画面を確かめる。 */
  async function ride() {
    await board();
    await pilot.drive("gas");
    await adv(1);
    await watch();
    await shot("4drive");
    await pilot.release();
  }

  /** 残っている目的地を、近い順に歩いて回る。 */
  async function collect() {
    let pictured = false;
    while (await active()) {
      const me = await player();
      const left = await targets();
      const next = left.sort((a, b) => gap(a, me) - gap(b, me))[0];
      const arrived = await pilot.go(next, { until: `!game.board.active||game.board.targets.length<${left.length}` });
      if (!pictured) await shot("2playing");
      pictured = true;
      if (!arrived) break;
      // 半径に入っただけで、まだ数えられていないときに、同じ場所で回り続けないようにする
      await adv(0.1);
      if ((await targets()).length === left.length && (await active())) break;
    }
  }

  const plays = {
    async meadow() {
      const info = await mission();
      const before = await money();
      await board();
      await begin(info);
      const [shop] = await targets();
      await pilot.go(shop, { until: "game.board.stageIndex===1||!game.board.active", lane: true });
      await ok("車でおにぎりを受け取れる", "game.board.active&&game.board.stageIndex===1");
      await shot("2playing");
      const [home] = await targets();
      await pilot.go(home, { until: "!game.board.active", lane: true });
      await rewarded(before, info);
      await pilot.stop();
    },

    async beach() {
      const info = await mission();
      const before = await money();
      await begin(info);
      await collect();
      await rewarded(before, info);
      await ride();
    },

    async festival() {
      const info = await mission();
      const before = await money();
      // 町の車は走らせたままにする。よけながら間に合うことが、この依頼の難しさの確認になる
      await board();
      await begin(info);
      for (let passed = 0; await active(); passed++) {
        const [flag] = await targets();
        const arrived = await pilot.go(flag, {
          lane: true,
          until: `!game.board.active||game.board.targets[0].x!==${flag.x}||game.board.targets[0].z!==${flag.z}`,
        });
        if (passed === 1) await shot("2playing");
        if (!arrived) break;
      }
      await rewarded(before, info);
      await pilot.stop();
    },

    async forest() {
      const info = await mission();
      const before = await money();
      await begin(info);
      await collect();
      await rewarded(before, info);
      await ride();
    },

    async field() {
      const info = await mission();
      const before = await money();
      await begin(info);
      for (let turn = 0; await active(); turn++) {
        const me = await player();
        // 金色の草は、少し遠くても先に抜く
        const cost = (w) => gap(w, me) - (w.kind === "goldgrass" ? 3 : 0);
        const [weed] = (await targets()).sort((a, b) => cost(a) - cost(b));
        await pilot.go(weed, {
          until: `!game.board.active||!game.board.targets.some(t=>t.x===${weed.x}&&t.z===${weed.z})`, seconds: 15,
        });
        if (turn === 5) await shot("2playing");
      }
      await ok("時間内に8本ぬいて、5級に合格する", "game.board.wallet.rank===1");
      await rewarded(before, { reward: info.reward + 8 * 8 });
      await ride();
    },
  };
  await plays[id]();
  await judgeDamage(id, { onFoot: ["beach", "forest", "field"].includes(id) });

  if (tools.phone) await ok("アクセルのボタンを一度も使わずに遊び切れる", "window.__gas===0");
  const [bad, seen] = await ev("[[...window.__bad],[...window.__seen]]");
  check("歩き、依頼中、運転中の画面を調べた", ["歩き", "運転中"].every((s) => seen.some((x) => x.startsWith(s)))
    && seen.some((x) => x.endsWith("依頼中")), seen.join("、"));
  check("操作部品と案内が、重ならず画面に収まる", !bad.length, bad.join("、"));
}
