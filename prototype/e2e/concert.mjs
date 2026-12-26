// 演奏会を、キー（PC）かタッチ（スマートフォン）の操作で、舞台で受けて、押して、報酬まで行う。
import { createPilot } from "./pilot.mjs";
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.character, paths.actions, paths.errands, paths.sound, paths.missions, paths.villagers, paths.audio,
    paths.bgm, paths.action, paths.concert, paths.festival],
  suites: byScreen("concert", [undefined, PHONES[0], PHONES[2]], { hash: "#area=festival" }),
};

const PROMPT = "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('演奏する')";
// 曲の時刻は画面の時計で進み、確認が進めるゲームの時間とは合わないので、時計を差し替えて一緒に進める
const FAKE_CLOCK = `window.__t=0;game.concert.now=()=>window.__t;
  window.__to=(t)=>{let left;while((left=t-(game.concert.play?.time()??t))>1e-9){const d=Math.min(0.1,left);window.__t+=d;game.advance(d)}}`;

export default async function (tools) {
  const { adv, check, cmd, ev, ok, phone, reload, shot, together } = tools;
  const pilot = createPilot(tools);
  const to = (time) => ev(`window.__to(${time})`);
  const play = (expression) => ev(`(()=>{const p=game.board.play;return ${expression}})()`);
  const onStage = "game.characters.filter(c=>c.position.y>0.25).length";

  async function accept(scene) {
    await pilot.go(await ev("game.board.spot.start"), { until: PROMPT });
    if (scene) await shot(scene);
    await ok("舞台の前で「演奏する」が出る", PROMPT);
    await pilot.use();
    await adv(0.2);
  }

  /** offsets を順に繰り返して、印からのずれを付けて押す。null の印は押さない。 */
  async function perform(offsets, scenes = {}) {
    const chart = await play("p.score.chart");
    for (const [i, at] of chart.entries()) {
      const offset = offsets[i % offsets.length];
      if (offset !== null) {
        await to(at + offset);
        await pilot.tapJump();
      }
      if (scenes[i]) {
        // 次の印が線に近づいた所を撮る
        await to(at + 0.25);
        await adv(0.05);
        await shot(scenes[i]);
      }
    }
    await to(await play("p.score.seconds") + 0.1);
    await adv(0.1);
    const counts = await ev("game.concert.play.counts");
    return { chart, counts };
  }

  async function setup() {
    await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
    await ev(FAKE_CLOCK);
  }

  await setup();
  await together();
  await accept("0stage");
  await ok("演奏会が始まる", "game.board.active&&game.board.mission.title==='演奏会'&&!document.getElementById('concert').hidden");
  await ok("残り時間は出ない", "document.getElementById('timer').hidden&&document.getElementById('timer-short').hidden");
  if (phone) {
    await ok("ジャンプの位置のボタンが「ならす」になる", "document.getElementById('jump').textContent==='ならす'");
    const over = await ev(`(()=>{const box=id=>{const e=document.getElementById(id);if(!e||!e.getClientRects().length)return null;return{id,r:e.getBoundingClientRect()}};
      const parts=['mission','side','who-button','menu-button','jump','concert'].map(box).filter(Boolean);
      const bad=[];for(const a of parts){const r=a.r;if(r.left<0||r.top<0||r.right>innerWidth+.5||r.bottom>innerHeight+.5)bad.push(a.id+' はみ出し');
        for(const b of parts)if(a.id<b.id&&r.left<b.r.right-.5&&b.r.left<r.right-.5&&r.top<b.r.bottom-.5&&b.r.top<r.bottom-.5)bad.push(a.id+' と '+b.id)}return bad})()`);
    check("印の帯とボタンが、ほかの部品と重ならず画面に収まる", !over.length, over.join());
  }
  await ok("4体が舞台に上がる", `${onStage}===4`);
  await to(1.5);
  await adv(3);
  await shot("1stage");

  // 1コマに0.4秒かかる描画。update に届く時間は0.05秒まで
  let worst = 0;
  const since = await ev("window.__t") - await play("p.time()");
  for (let i = 0; i < 10; i++) {
    await ev("window.__t+=0.4;game.advance(0.05)");
    worst = Math.max(worst, await play(`Math.max(0,...[...document.querySelectorAll('#concert-lane b')].map((note,i)=>{
      const shown=(parseFloat(note.style.left)-18)/82*2;const {index}=p.markers()[i];return Math.abs(shown-(p.score.chart[index]-(window.__t-${since})))}))`));
  }
  check("描画が遅くても、印の位置と曲の時刻のずれは0.05秒以下", worst <= 0.05, `${worst}`);
  await adv(4);

  // ここまでに通り過ぎた印の分は押さない
  const money = await ev("game.board.money");
  const skipped = await play("p.results.length");
  const chart = await play("p.score.chart");
  for (let i = skipped; i < chart.length; i++) {
    const offset = [0, 0, 0, 0.13, 0, null][i % 6];
    if (offset !== null) {
      await to(chart[i] + offset);
      await pilot.tapJump();
    }
    if (i === skipped + 6) {
      await to(chart[i + 1] - 0.05);
      await shot("2playing");
    }
  }
  const counts = await play("p.counts");
  check("押した時機が、ぴったりとまあまあとはずれに分かれる", counts.perfect > 5 && counts.good > 1 && counts.miss > skipped, JSON.stringify(counts));
  await ok("住人が客席に集まる", "game.villagers.list.filter(v=>v.audience).length===6");
  await to(await play("p.score.seconds") + 0.1);
  await adv(0.3);
  await ok("できばえが出る", "document.getElementById('concert-judge').textContent.includes('ぴったり')");
  await ok("できばえに合わせて、住人が喜ぶ", "game.villagers.list.some(v=>v.cheer&&v.cheer.text)");
  await shot("3result");
  const earned = await ev("game.board.money") - money;
  check("できばえに応じて80〜250円もらえる", earned > 80 && earned <= 250, `${earned}`);
  await adv(4);
  await ok("終わると帯が消え、舞台から降りて、ジャンプに戻る",
    `document.getElementById('concert').hidden&&${onStage}===0&&document.getElementById('jump').textContent==='ジャンプ'`);
  await shot("4after");
  await adv(25);
  await ok("客席の住人は散歩に戻る", "game.villagers.list.every(v=>!v.audience)");

  // 消音は、キーを打つとタッチの画面がPCの表示に変わるので、直接切り替える
  await ev("game.audio.on&&game.audio.toggle()");
  await accept();
  await ok("次は速い曲になる", "game.board.play.song.pace==='はやい'");
  await to(3);
  const before = await play("p.time()");
  // ページを切り替えたことは、画面なしのブラウザでは起こせないので、状態と知らせを作る
  const hide = (hidden) => ev(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>${hidden}});document.dispatchEvent(new Event('visibilitychange'))`);
  await hide(true);
  await ev("window.__t+=60;game.advance(0.05)");
  await ok("ページが隠れている間は、曲が止まる", `game.board.play.time()===${before}`);
  await hide(false);
  const quiet = await perform([0], { 12: "5fast" });
  check("音を消していても、戻ったあと続きから最後まで遊べる", quiet.counts.perfect > quiet.chart.length * 0.8, JSON.stringify(quiet.counts));
  await adv(4);
  await ok("速い曲も、報酬をもらって終わる", "!game.board.active&&document.getElementById('toast').textContent.includes('成功')");

  // 本物の時計。音の時計に合わせて曲が進み、音も予約される
  await ev("game.concert.now=null;game.audio.toggle()");
  await accept();
  const start = await play("p.time()");
  await tools.wait(1500);
  await adv(0.1);
  const passed = await play("p.time()") - start;
  check("差し替えない時計でも、曲の時刻が進む", passed > 1 && passed < 4, `${passed}`);
  await ok("音が予約される", "game.concert.music.played>0");
  await ev("document.getElementById('quit').click()");
  await adv(0.3);
  await ok("途中でやめても、舞台から降りて帯が消える", `!game.board.active&&document.getElementById('concert').hidden&&${onStage}===0`);

  await cmd("Page.addScriptToEvaluateOnNewDocument", { source: "delete window.AudioContext" });
  await reload();
  await setup();
  await accept();
  await ok("音の機能がない", "game.audio.state==='none'");
  const rich = await ev("game.board.money");
  const silent = await perform([null]);
  await adv(4);
  check("音の機能がなくても、何も押さなくても、最後まで進む", silent.counts.miss === silent.chart.length, JSON.stringify(silent.counts));
  await ok("全部はずしても、80円もらえる", `!game.board.active&&game.board.money===${rich}+80`);
}
