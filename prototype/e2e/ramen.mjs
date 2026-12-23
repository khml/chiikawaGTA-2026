// ラーメン屋のお手伝いを、キーとマウス（PC）かタッチ（スマートフォン）の操作で、選ぶ所から報酬まで行う。
import { LEVELS } from "../src/quality.ts";
import { createPilot } from "./pilot.mjs";

// budget.mjs と同じ基準。元の草原を6か所から見た平均
const BASELINE = 745_774;
const GROWTH = 1.2;
const ASK = "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('依頼をきく')";

/** ボタンの真ん中を、指かマウスで押す。 */
export async function press({ adv, cmd, middleOf, phone }, selector, index = 0) {
  const [x, y] = await middleOf(selector, index);
  if (phone) {
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 9, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  }
  await adv(0.1);
}

/** 画面の外へのはみ出し、隠れた中身、押す部品どうしの重なり、ほかの画面の部品の写り込みを並べる。 */
const LAYOUT = `(()=>{const bad=[],panel=document.getElementById('ramen'),outer=panel.getBoundingClientRect();
  if(panel.scrollHeight>panel.clientHeight+1||panel.scrollWidth>panel.clientWidth+1)bad.push('画面に収まらず'+(panel.scrollHeight-panel.clientHeight)+'px隠れる');
  if(outer.left<-.5||outer.top<-.5||outer.right>innerWidth+.5||outer.bottom>innerHeight+.5)bad.push('画面がはみ出し');
  const boxes=[...panel.querySelectorAll('button,#ramen-order,#ramen-boil,#ramen-guide,header b,#ramen-time,#ramen-money')]
    .filter(e=>e.getClientRects().length).map(e=>[e.id||e.textContent,e,e.getBoundingClientRect()]);
  for(const [a,e,r] of boxes){
    if(r.left<outer.left-.5||r.right>outer.right+.5||r.top<outer.top-.5||r.bottom>outer.bottom+.5)bad.push(a+' はみ出し');
    if(e.scrollWidth>e.clientWidth+1&&e.clientWidth)bad.push(a+' の文字が切れる');
    if(e.tagName==='BUTTON'&&(r.width<40||r.height<40))bad.push(a+' が小さい');
    for(const [b,f,q] of boxes)if(e!==f&&a<b&&r.left<q.right-.5&&q.left<r.right-.5&&r.top<q.bottom-.5&&q.top<r.bottom-.5)bad.push(a+' と '+b+' が重なる');
  }
  for(const id of ['mission','side','characters','prompt','turn','stick-zone','buttons','help','toast','who','guide'])
    if(document.getElementById(id).getClientRects().length)bad.push(id+' が出ている');
  return bad})()`;

export default async function (tools) {
  const { adv, check, draw, ev, ok, phone, shot, tap } = tools;
  const pilot = createPilot(tools);
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  // 混んだ機械で影が切られると、三角形を少なく数えてしまうので、budget.mjs と同じく固定する
  await ev(`game.quality.level=${LEVELS.length - 1};game.quality.apply(${JSON.stringify(LEVELS[0])})`);
  const start = await ev("(()=>{const m=game.area.missions.find(m=>m.title==='森のラーメン出前');return m.start})()");
  const money = () => ev("game.board.money");
  const step = () => ev("document.getElementById('ramen').dataset.step");
  const open = () => ev("!document.getElementById('ramen').hidden");
  const items = () => ev("[...document.querySelectorAll('#ramen-items button')].map(b=>b.textContent)");
  const order = () => ev("[...document.querySelectorAll('#ramen-order .ramen-pick')].map(e=>e.textContent)");
  const guide = () => ev("document.getElementById('ramen-guide').textContent");

  async function layout(label) {
    const bad = await ev(LAYOUT);
    check(`${label}の画面は、はみ出しと重なりがない`, !bad.length, bad.join("、"));
  }

  /** 名前が text で始まるボタンを押す。 */
  async function choose(text) {
    const index = (await items()).findIndex((label) => label.startsWith(text));
    if (index < 0) throw new Error(`「${text}」のボタンがありません: ${await items()}`);
    await press(tools, "#ramen-items button", index);
  }

  /** 麺を上げるのは、ゆで加減の棒が、ちょうどよい所の中ほどへ来たとき。 */
  async function waitForNoodle() {
    for (let i = 0; i < 80; i++) {
      const good = await ev(`(()=>{const [z,f]=document.getElementById('ramen-boil').children;
        return parseFloat(f.style.width)>=parseFloat(z.style.left)+parseFloat(z.style.width)/2})()`);
      if (good) return;
      await adv(0.1);
    }
  }

  /** 注文どおりに1杯作って出す。record を渡すと、手順ごとに呼ぶ。 */
  async function cook(record) {
    const [soup, ...toppings] = await order();
    await record?.("soup");
    await choose(soup);
    await choose("ゆで始める");
    await waitForNoodle();
    await record?.("noodle");
    await choose("上げる");
    for (const topping of toppings) await choose(topping);
    await record?.("topping");
    await choose("どうぞ");
    return toppings.length;
  }

  /** お客さんが、画面の部品に隠れず映っているか。 */
  async function seen(label) {
    await adv(0.8);
    await draw();
    const [x, y, covered] = await ev(`(()=>{const p=game.area.kitchen.guest,c=game.area.center;
      const v=game.camera.position.clone().set(p.x+c.x,0.7,p.z+c.z).project(game.camera);
      const x=(v.x+1)/2*innerWidth,y=(1-v.y)/2*innerHeight,b=document.getElementById('ramen').getBoundingClientRect();
      return [Math.round(x),Math.round(y),x>b.left&&x<b.right&&y>b.top&&y<b.bottom]})()`);
    check(`${label}のお客さんが、画面の部品に隠れない`, x > 0 && y > 0 && !covered && x < (phone?.[0] ?? 800) && y < 2000, `${x},${y}`);
  }

  async function triangles(label) {
    for (const [time, clock] of [["昼", 0], ["夜", 300]]) {
      await ev(`game.clock.set(${clock})`);
      await adv(0.1);
      await draw();
      await shot(`${label}-${clock ? "night" : "day"}`);
      const ratio = (await ev("game.drawn.triangles")) / BASELINE;
      check(`${time}の${label}のお客さんがいる間の三角形が、元の草原の${GROWTH}倍以下`, ratio <= GROWTH, `${ratio.toFixed(2)}倍`);
      console.log(`  ${time}の${label}: ${ratio.toFixed(2)}倍`);
    }
    await ev("game.clock.set(0)");
    await adv(0.1);
  }

  async function ask() {
    await pilot.go(start, { until: ASK });
    await pilot.use();
    await adv(0.3);
  }

  await ask();
  await ok("料理番に話しかけても、依頼はまだ始まらない", "!game.board.active");
  check("出前、食べる、お手伝いを選べる", (await items()).map((label) => label.slice(0, 2)).join() === "出前,ラー,お手", await items());
  await layout("選ぶ");
  await shot("1choose");

  await choose("お手伝い");
  const before = await money();
  check("お手伝いが始まり、スープから選ぶ", await step() === "soup" && (await order()).length === 3, `${await step()} ${await order()}`);
  const town = await ev("JSON.stringify([game.traffic.cars.map(c=>c.x),game.villagers.list.map(v=>v.x)])");
  const clock = await ev("JSON.stringify(game.clock)");
  await adv(2);
  check("お手伝いの間は町が止まり、昼と夜は進む",
    town === await ev("JSON.stringify([game.traffic.cars.map(c=>c.x),game.villagers.list.map(v=>v.x)])") && clock !== await ev("JSON.stringify(game.clock)"));
  await seen("1人目");
  await layout("スープを選ぶ");
  await shot("2order");
  await triangles("guest1");

  await cook(async (name) => {
    await layout(name);
    await shot(`3${name}`);
  });
  check("注文どおりでゆで加減もよいと、50円もらえる", await money() === before + 50, await money() - before);

  if (!phone) {
    const [soup, ...toppings] = await order();
    const digit = async (names, name) => tap(`Digit${names.indexOf(name) + 1}`, `${names.indexOf(name) + 1}`);
    await digit(["しょうゆ", "みそ", "しお"], soup);
    await adv(0.1);
    await tap("Space", " ");
    await waitForNoodle();
    await tap("Space", " ");
    await adv(0.1);
    for (const topping of toppings) await digit(["たまご", "のり", "ねぎ", "チャーシュー"], topping);
    await tap("Space", " ");
    await adv(0.1);
    check("キーだけでも、1杯作って出せる", await money() === before + 100, `${await money() - before} ${await guide()}`);
  } else await cook();
  await cook();
  check("3杯作ると、150円もらえる", await money() === before + 150, await money() - before);
  const large = await ev("document.getElementById('ramen-order').textContent");
  check("4人目は食いしん坊で大盛りを頼み、3杯続けたので具が3つ", large.includes("大盛り") && (await order()).length === 4, large);
  await seen("食いしん坊");
  await shot("4large");
  await triangles("gourmet");
  await cook(async (name) => {
    await layout(`大盛りの${name}`);
    await shot(`4large-${name}`);
  });
  check("具が3つのラーメンは、60円もらえる", await money() === before + 210, await money() - before);

  await press(tools, "#ramen-close");
  check("途中でやめると、作った杯数と稼いだお金が出る", await step() === "over" && /4杯.*210円/.test(await guide()), await guide());
  check("やめても、それまでの報酬が残る", await money() === before + 210);
  await layout("終わりの");
  await shot("5quit");
  await choose("もう一度");
  check("すぐにもう一度始められる", await step() === "soup" && await ev("document.getElementById('ramen-money').textContent") === "0円");

  await cook();
  const [soup] = await order();
  await choose(soup);
  // 90秒を操作で待つと長いので、時間だけを進める
  await adv(90);
  check("時間切れでも、作った杯数と稼いだお金が出る", await step() === "over" && /1杯.*50円/.test(await guide()), await guide());
  check("時間切れでも、それまでの報酬が残る", await money() === before + 260, await money() - before);
  await layout("時間切れの");
  await shot("6timeup");
  await choose("もう一度");
  check("時間切れのあとも、すぐにもう一度始められる", await step() === "soup");

  await press(tools, "#ramen-close");
  await press(tools, "#ramen-close");
  check("閉じると町へ戻る", !(await open()) && !(await ev("document.body.classList.contains('cooking')")));
  await adv(0.3);
  await ask();
  if (!phone) {
    await tap("Escape", "Escape");
    await adv(0.1);
    check("選ぶ画面は、Escで閉じられる", !(await open()));
    await ask();
  }
  await choose("出前");
  await adv(0.3);
  await ok("出前を選ぶと、これまでの依頼が始まる", "game.board.active&&game.board.mission.title==='森のラーメン出前'");
}
