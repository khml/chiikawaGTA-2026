// 4人の住人の依頼を、キー（PC）かタッチ（スマートフォン）の操作で、住人から受けて報酬まで行う。
import { RESIDENT_VOICES } from "../src/voices.ts";
import { crowding, spilled } from "./fits.mjs";
import { createPilot } from "./pilot.mjs";

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// これより遠い場所へは、歩かずに車で向かう
const WALK_LIMIT = 25;
// 朝の始まり。住人が持ち場にいる時間を、長く取れる
const MORNING = 430;

export default async function (tools) {
  const { adv, brief, check, cmd, ev, go, middleOf, ok, phone, shot } = tools;
  const pilot = createPilot(tools);
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  // 番人と花育ての4つは mountain-life、粉屋と舟大工の4つは village-life で確かめる
  const quests = await ev(`game.areas.flatMap((a,i)=>a.missions.filter(m=>m.from&&!['hutkeeper','grower','miller','shipwright'].includes(m.from))
    .map(({title,from,start,reward,seconds,stages,ask,thanks})=>({i,title,from,start,reward,seconds,ask,thanks,play:stages.some(s=>s.play)})))`);
  check("住人の依頼が13ある", quests.length === 13, quests.map((q) => q.title).join());
  const toast = () => ev("document.getElementById('toast').textContent");
  const driving = () => ev("game.driving>=0");

  async function press(selector) {
    const [x, y] = await middleOf(selector);
    if (phone) {
      await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 9, x, y }] });
      await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
    await adv(0.2);
  }

  /** 料理番だけは、話しかけたあとに出前を選ぶと始まる。 */
  async function take(from) {
    await pilot.use();
    await adv(0.2);
    // スティックを倒した直後のタップは、描画を止めている間だけ届かないことがある。遊びの不具合と見分けられるよう、押し直したことを残す
    if (phone && from !== "cook" && !(await ev("game.board.active"))) {
      console.log(`  ${from}: 1回目のタップで始まらず、押し直した`);
      await pilot.use();
      await adv(0.2);
    }
    if (from !== "cook") return;
    await press("#ramen-items button");
    // スティックを倒した直後の1回目のタップは、描画を止めている間だけクリックにならないことがある
    if (!(await ev("game.board.active"))) await press("#ramen-items button");
  }

  async function board() {
    const me = await pilot.state();
    const car = (await ev("game.cars.map(({state:{x,z,heading}})=>({x,z,heading}))")).sort((a, b) => gap(a, me) - gap(b, me))[0];
    await pilot.go({ x: car.x + Math.cos(car.heading) * 1.5, z: car.z - Math.sin(car.heading) * 1.5 },
      { until: "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('車に乗る')" });
    await pilot.use();
    await adv(0.8);
  }

  async function getOut() {
    await pilot.stop();
    await pilot.use();
    await adv(0.8);
  }

  /** target の目的地を片付ける。遠ければ車で、歩きが要る段階なら近くの駐車場から歩く。 */
  async function visit(target, onFoot) {
    const done = `!game.board.active||!game.board.targets.some(t=>t.x===${target.x}&&t.z===${target.z})`;
    const far = gap(await pilot.state(), target) > WALK_LIMIT;
    if (far && !(await driving())) await board();
    if (onFoot && await driving()) {
      const parking = (await ev("game.areas.flatMap(a=>a.parking)")).sort((a, b) => gap(a, target) - gap(b, target))[0];
      if (far) await pilot.go(parking, { reach: 3, lane: true });
      await getOut();
    }
    await pilot.go(target, { until: done, lane: true });
    await pilot.release();
    if (!(await ev(done))) console.log(`  届かなかった: ${await surroundings(target)}`);
  }

  // まれにしか止まらないので、もう一度流しても同じ場面にならない。止まったその場で、原因を探す材料を残す。
  // 離れた通路を車がふさぐと、その場から動けなくなるので、車は近くだけでなく、すべて出す
  const surroundings = (target) => ev(`(()=>{const p=game.cars[game.driving]?.state??game.characters[game.active].position;
    const near=o=>Math.hypot(o.x-p.x,o.z-p.z)<6;const place=({x,z})=>[x,z].map(v=>+v.toFixed(2));
    return JSON.stringify({to:place(${JSON.stringify(target)}),at:place(p),driving:game.driving,time:Math.round(game.clock.time),
      cars:game.cars.map((c,i)=>[i,...place(c.state),Math.round(c.damage.amount)]),
      traffic:game.traffic.circles.filter(near).map(place),people:game.villagers.circles.filter(near).map(place)})})()`);

  /**
   * 住人が気付いてから、ボタンに「依頼をきく」が出るまでの、いちばん長い秒数。測れなければ null。
   * 時間だけを進める確認は、最後の刻みで間引きをやめるので、止めないと、何秒おきに写しても0秒になる。
   */
  async function answered(from, start, ask) {
    const place = (dz) => ev(`game.characters[game.active].position.set(${start.x},0,${start.z + dz})`);
    const seen = `[${ask},game.views.some(v=>v.villagers.list.some(o=>o.who===${JSON.stringify(from)}&&o.talking))]`;
    const once = async (offset) => {
      await place(4);
      await adv(0.5);
      for (let tick = 0; tick < offset; tick++) await adv(1 / 60);
      if ((await ev(seen))[0]) return null;
      await place(0);
      let since = null;
      for (let tick = 0; tick < 60; tick++) {
        await adv(1 / 60);
        const [shown, noticed] = await ev(seen);
        if (noticed) since ??= tick;
        if (shown) return since === null ? null : (tick - since) / 60;
      }
      return null;
    };
    await ev("game.features.hurry=()=>{}");
    const waits = [];
    // 写す番のどこで気付くかで待ち時間が変わる
    for (let offset = 0; offset < 6; offset++) waits.push(await once(offset));
    await ev("delete game.features.hurry");
    await place(4);
    await adv(0.2);
    return waits.includes(null) ? null : Math.max(...waits);
  }

  /** 受けた依頼を、画面の操作でやめる。 */
  async function quit() {
    const money = await ev("game.board.money");
    if (phone) {
      await press("#menu-button");
      await ev("[...document.querySelectorAll('#menu button')].find(b=>b.textContent==='依頼をやめる').id='quit-item'");
      await press("#quit-item");
    } else await press("#quit");
    await ok("「依頼をやめる」を押すと、報酬なしで待機に戻る", `!game.board.active&&game.board.money===${money}`);
  }

  // 依頼を回る道のりと報酬は、画面の大きさを使わない。始め方は、話しかけるだけの人と、一覧から選ぶ料理番の2通りある
  const short = brief && [quests.findIndex(({ play }) => !play), quests.findIndex(({ from }) => from === "cook")];
  for (const [n, { i, title, from, start, reward, seconds, play, ask: words, thanks }] of quests.entries()) {
    // 討伐は、回って終える依頼ではないので hunt.mjs で確かめる
    if (play || (short && !short.includes(n))) continue;
    const voice = RESIDENT_VOICES[from];
    if (await driving()) await getOut();
    // 続けて行ううちに昼や夜になると、住人は持ち場を離れる
    await ev(`game.clock.set(${MORNING})`);
    for (let i = 0; i < 30; i++) {
      const now = await ev(`game.features.get('routine').stateOf(${JSON.stringify(from)})`);
      // 山の住人は予定を持たず、いつも持ち場にいる
      if (!now || (!now.walking && !now.asleep && gap(now, start) < 4)) break;
      await adv(2);
    }
    // 2つの依頼を順に渡す住人がいるので、2つ目は1つ目を終えた状態にして始める
    const nth = quests.slice(0, n).filter((q) => q.from === from).length;
    await ev(`(()=>{const c=game.characters[game.active];c.position.set(${start.x},0,${start.z + 4})})()`);
    await adv(0.2);
    await ev(`(()=>{game.board.offers.get(${JSON.stringify(from)}).turn=${nth};game.board.wait()})()`);
    await adv(0.2);
    await go(start.x, start.z + 4);
    const ask = "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('依頼をきく')";
    if (!n) {
      const seconds = await answered(from, start, ask);
      check("住人が気付いてから0.2秒以内に、ボタンが「依頼をきく」になる", seconds !== null && seconds <= 0.2, `${seconds}秒`);
    }
    await pilot.go(start, { until: ask });
    await adv(0.1);
    const [asks, line] = await ev(`[${ask},document.getElementById('mission-title').textContent]`);
    check(`「${title}」の案内の1行は、ボタンと同じ住人を指す`, asks && line === `${voice.name}の依頼：${title}`, line);
    await ok(`「${title}」は、光に入っただけでは始まらない`, "!game.board.active");
    await take(from);
    const began = await toast();
    check(`「${title}」が${voice.name}の前で始まり、一言話す`,
      (await ev("game.board.mission.title")) === title && began.includes(words ?? voice.ask), `${i} ${began}`);
    await shot(`${n}start`);
    if (short) {
      const over = await ev(crowding("#mission,#side,#menu-button,#who-button,#stick,#jump,#prompt"));
      check("依頼の途中の部品は、はみ出さず、重ならない", !over, over);
      const wide = await ev(spilled("#mission"));
      check("文字が枠からはみ出さない", !wide, wide);
      await quit();
      continue;
    }
    if (!n) {
      await quit();
      await pilot.go(start, { until: ask });
      await take(from);
    }
    const money = await ev("game.board.money");
    for (let left = 0; left < 20 && await ev("game.board.active"); left++) {
      const { onFoot, targets } = await ev("({onFoot:Boolean(game.board.stage.onFoot),targets:game.board.targets.map(({x,z})=>({x,z}))})");
      const me = await pilot.state();
      await visit(targets.sort((a, b) => gap(a, me) - gap(b, me))[0], onFoot);
    }
    const ended = await toast();
    const earned = (await ev("game.board.money")) - money;
    check(`「${title}」を終えると報酬がもらえ、${voice.name}がお礼を言う`,
      earned >= reward && ended.includes(thanks ?? voice.thanks), `${earned} ${ended}`);
    if (seconds) {
      const spare = (earned - reward) / 2;
      check(`「${title}」は、制限時間の3割以上を残して終えられる`, spare >= seconds * 0.3, `残り約${spare}秒 / ${seconds}秒`);
      console.log(`  ${title}: 残り約${spare}秒`);
    }
  }
  await ok("依頼を終えると、次の依頼の案内に戻る", "!game.board.active");
  await shot("9end");
}
