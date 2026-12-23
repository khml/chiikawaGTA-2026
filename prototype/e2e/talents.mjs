// 得意なことの表示、1体につき1つの依頼を始めて終えるまで、滑空とプロペラの使い分け。
// 目的地へは、キーかタッチの操作だけで歩く。
import { createPilot } from "./pilot.mjs";

const NAMES = ["ちいかわ", "ハチワレ", "うさぎ", "モモンガ"];
const LABELS = ["草を2本ぬき", "お礼が1割増し", "高く跳び速い", "長押しで滑空"];

export default async function (tools) {
  const { adv, check, cmd, down, ev, middleOf, ok, phone, shot, tap, up, wait } = tools;
  const pilot = createPilot(tools);
  const press = async (selector, index = 0) => {
    const [x, y] = await middleOf(selector, index);
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 7, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(80);
  };
  const switchTo = async (i) => {
    if (phone) {
      await press("#who-button");
      await press("#who-list button", i);
    } else await tap(`Digit${i + 1}`, `${i + 1}`);
    await adv(0.2);
  };
  const me = "game.characters[game.active]";
  const quiet = () => ev("game.traffic.cars.length=0;game.villagers.list.forEach(v=>Object.assign(v,{greeting:1e9,friend:{x:v.x,z:v.z+1}}))");

  // 一覧を読み取る式。名前の下の言葉は CSS が書き出す
  const shownTalents = (selector) => ev(`[...document.querySelectorAll('${selector}')].map(b=>b.getClientRects().length?getComputedStyle(b,'::after').content.replaceAll('"',''):'')`);
  await adv(13);
  if (phone) {
    await press("#who-button");
    const listed = await shownTalents("#who-list button");
    check("交代の一覧に、4体の得意なことが出る", listed.join() === LABELS.join(), listed.join());
    await ok("一覧が画面に収まる",
      "(()=>{const r=document.getElementById('who-list').getBoundingClientRect();return r.right<=innerWidth&&r.bottom<=innerHeight&&[...document.querySelectorAll('#who-list button')].every(b=>b.scrollWidth<=b.clientWidth+1)})()");
    await shot("1who");
    await press("#who-button");
    await press("#menu-button");
    await ok("「☰」に、操作中の子の得意なことが出る",
      `getComputedStyle(document.getElementById('menu'),'::after').content.includes('${NAMES[0]}：${LABELS[0]}')`);
    await shot("2menu");
    await press("#menu-button");
  } else {
    const listed = await shownTalents("#characters button");
    check("キャラの並びに、4体の得意なことが出る", listed.join() === LABELS.join(), listed.join());
    await shot("1characters");
  }

  /** 依頼を掲示板で選んだ状態にして、開始の場所のそばへ移る。 */
  const choose = async (area, title) => {
    const start = await ev(`(()=>{const a=game.areas.find(a=>a.id==='${area}');const m=a.missions.find(m=>m.title==='${title}');return {x:m.start.x,z:m.start.z,from:m.from??null}})()`);
    await ev(`game.characters[game.active].position.set(${start.x},0,${start.z + 3})`);
    await adv(0.5);
    await quiet();
    await ev(`game.board.choose(game.area.missions.find(m=>m.title==='${title}'))`);
    await adv(0.2);
    return start;
  };
  const running = (title) => ev(`game.board.active&&game.board.mission.title==='${title}'`);
  const nearest = () => ev(`(()=>{const p=${me}.position;const [t]=[...game.board.targets].sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z));return t&&{x:t.x,z:t.z}})()`);
  const gone = (t) => `!game.board.active||!game.board.targets.some(o=>o.x===${t.x}&&o.z===${t.z})`;
  /** 目的地を近い順に回る。arrived は、印のそばで得意なことを使う操作。返すのは、始めてからの秒数。 */
  const finish = async (title, shotName, arrived, { reach = 0.8 } = {}) => {
    await ev("(()=>{window.__used=0;const advance=window.__advance??=game.advance.bind(game);game.advance=s=>{if(game.board.active)window.__used+=s;advance(s)}})()");
    for (let n = 0; n < 16 && await ev("game.board.active"); n++) {
      const target = await nearest();
      const close = `Math.hypot(${me}.position.x-(${target.x}),${me}.position.z-(${target.z}))<${reach}`;
      await pilot.go(target, { until: `(${gone(target)})||${close}`, seconds: 40 });
      if (n === 0) {
        await adv(0.2);
        await shot(shotName);
      }
      await arrived?.(target);
    }
    await ok(`「${title}」を終えられる`, `!game.board.active&&game.board.timesOf('${title}')===1`);
    const used = await ev("window.__used");
    console.log(`  ${title}: ${used.toFixed(1)}秒`);
    return used;
  };
  const walkIn = async (title, start) => {
    await pilot.go(start, { until: "game.board.active", seconds: 20 });
    check(`「${title}」が始まる`, await running(title));
  };

  // ちいかわ：2本ずつ抜けるので、6回で12本
  let title = "原っぱの草むしり";
  await walkIn(title, await choose("field", title));
  let visits = 0;
  // 草は、印のそばに立っただけでは抜けないので、抜ける所まで歩く
  await finish(title, "3weed", async () => visits++, { reach: 0 });
  check("ちいかわは、6か所で12本抜き終える", visits === 6, `${visits}か所`);

  // ハチワレ：本屋さんに話を聞いて始め、短く話して回る
  title = "お話会のお知らせ";
  await switchTo(1);
  await choose("meadow", title);
  const seller = await ev("(()=>{const v=game.villagers.list.find(v=>v.who==='bookseller');return {x:v.x,z:v.z}})()");
  await ev(`${me}.position.set(${seller.x - 0.5},0,${seller.z - 3})`);
  await ev("game.villagers.list.find(v=>v.who==='bookseller').greeting=0");
  await pilot.go(seller, { until: "document.getElementById('prompt').textContent.includes('依頼をきく')&&!document.getElementById('prompt').hidden", seconds: 20 });
  await pilot.use();
  await adv(0.3);
  check(`「${title}」を本屋さんから受けられる`, await running(title));
  const money = await ev("game.board.money");
  await finish(title, "4talk", async (target) => {
    await adv(0.8);
    check("ハチワレは、1秒足らずで伝え終わる", await ev(gone(target)));
  });
  const paid = await ev("game.board.money") - money;
  await ok("お礼の1割増しが、知らせに出る", "document.getElementById('toast').textContent.includes('話し上手で')");
  check("お礼が増えている", paid > 150, `${paid}円`);
  await shot("5tip");

  // うさぎ：高く跳んで取る
  title = "ひっかかった風船";
  await switchTo(2);
  await walkIn(title, await choose("festival", title));
  await finish(title, "6balloon", async (target) => {
    await pilot.tapJump();
    await adv(0.9);
    check("うさぎは、跳ぶだけで風船を取れる", await ev(gone(target)));
  });

  // モモンガ：長押しで浮いて取る
  title = "風のわたげ";
  await switchTo(3);
  await walkIn(title, await choose("beach", title));
  let glided = false;
  await finish(title, "7fluff", async (target) => {
    await pilot.holdJump(true);
    await adv(0.8);
    if (!glided) {
      await ok("押し続けると、浮いて滑空する", `${me}.gliding&&${me}.position.y>0.05`);
      await shot("8glide");
      glided = true;
    }
    await adv(0.4);
    await pilot.holdJump(false);
    await adv(0.6);
    check("モモンガは、長く浮くだけでわたげを取れる", await ev(gone(target)));
  });

  // プロペラを持っていても、押し続けは滑空、押し直しは飛ぶ
  await ev("game.shop.owned.add('propeller')");
  await adv(0.5);
  await pilot.holdJump(true);
  await adv(0.6);
  await ok("プロペラがあっても、押し続けは滑空になる", `${me}.gliding&&!game.flight.flyer`);
  await pilot.holdJump(false);
  await adv(2);
  await pilot.tapJump();
  await adv(0.2);
  if (phone) await pilot.holdJump(true);
  else await down("Space", " ");
  await adv(0.8);
  await ok("空中で押し直すと、プロペラで飛ぶ", `game.flight.flyer===${me}&&!${me}.gliding&&${me}.position.y>1`);
  await shot("9fly");
  if (phone) await pilot.holdJump(false);
  else await up("Space", " ");
}
