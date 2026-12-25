// 釣りと虫とりを、キー（PC）かタッチ（スマートフォン）の操作だけで、始めてから図鑑に残るまで行う。
// あわせて、貝ひろいで貝が残ること、図鑑の画面の収まり、開き直しても残ることを確かめる。
import { CREATURES } from "../src/creatures.ts";
import { meadow } from "../src/areas/meadow/area.ts";
import { LEVELS } from "../src/quality.ts";
import { BASELINE, GROWTH } from "./budget.mjs";

const { shop: SHOP, ponds: [pond] } = meadow;

export default async function ({ adv, check, cmd, down, draw, ev, go, middleOf, ok, phone, reload, shot, tap, up, wait }) {
  const touch = async (type, points) => {
    await cmd("Input.dispatchTouchEvent", { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
    await wait(60);
  };
  const press = async (selector, index) => {
    await touch("touchStart", [[7, ...(await middleOf(selector, index))]]);
    await touch("touchEnd", []);
  };
  const act = () => (phone ? press("#prompt") : tap("KeyE", "e"));
  const jump = () => (phone ? press("#jump") : tap("Space", " "));
  const text = (id) => ev(`document.getElementById('${id}').textContent`);
  const money = () => ev("game.board.money");
  const count = () => ev("game.features.get('field-guide').guide.size");
  const phase = () => ev("game.features.get('fishing').phase");
  /** condition が成り立つまで、ゲームの時間を少しずつ進める。 */
  const until = async (condition, seconds = 20) => {
    for (let t = 0; t < seconds; t += 0.1) {
      if (await ev(condition)) return true;
      await adv(0.1);
    }
    return false;
  };
  const me = "game.characters[game.active]";

  await ev("game.clock.set(0);game.views.forEach(v=>v.traffic.cars.length=0);game.board.money=1000");
  await go(pond.x + pond.rx + 0.5, pond.z);
  await adv(0.3);
  await ok("竿が無ければ、池の岸で釣りは出ない", "!document.getElementById('prompt').textContent.includes('釣り')");

  await go(SHOP.x, SHOP.z);
  await adv(0.5);
  await act();
  await adv(0.5);
  for (const name of ["釣り竿", "虫とり網"]) {
    await ev(`document.querySelector('#shop-items button[aria-label^="${name}"]').click()`);
  }
  await ok("竿と網を、お店で買える", "game.shop.owned.has('rod')&&game.shop.owned.has('net')&&game.board.money===650");
  // キーを押すとPCの表示に切り替わるので、スマートフォンでは指で閉じる
  if (phone) await press("#shop-close");
  else await tap("Escape", "Escape");
  await adv(0.2);

  // 釣り
  await go(pond.x + pond.rx + 0.5, pond.z);
  await adv(0.3);
  check("竿があると、池の岸で「釣りをする」が出る", (await text("prompt")).includes("釣りをする"), await text("prompt"));
  await act();
  await adv(0.3);
  check("釣りを始めると、行動ボタンは「やめる」になる", (await text("prompt")).includes("やめる"), await text("prompt"));
  check("ジャンプのボタンは「引く」になる", (await text(phone ? "jump" : "space-does")) === "引く");
  await ok("浮きを待つ間は、歩けない", `(()=>{const p=${me}.position.clone();game.held.forward=true;game.advance(0.5);game.held.forward=false;return ${me}.position.distanceTo(p)<0.01})()`);
  await shot("1fishing");
  const before = await money();
  check("浮きが沈む", await until("game.features.get('fishing').phase==='bite'"));
  await shot("2bite");
  await adv(2);
  check("引かないと逃げられ、竿は出したままで、お金も図鑑も変わらない",
    (await phase()) === "waiting" && (await money()) === before && (await count()) === 0 && (await text("toast")).includes("にげられ"));
  check("もう一度、浮きが沈む", await until("game.features.get('fishing').phase==='bite'"));
  await jump();
  await adv(0.9);
  check("沈んだときに引くと釣れて、図鑑に残る", (await count()) === 1 && (await phase()) === null, await text("toast"));
  await ev("document.getElementById('toast').hidden=true");
  await shot("3caught");
  await act();
  await adv(0.3);
  await act();
  await adv(0.3);
  check("「やめる」で竿をしまう", (await phase()) === null);
  await adv(2);

  // 虫とり
  await go(9, 9);
  check("網を持っていると、草木のそばに虫が出る", await until("game.features.get('bugs').list.length>0"));
  /** 虫まで何にもふさがれずに歩ける 3.2m 先に立ち、正面に見る。 */
  const approach = async () => {
    // 好きに歩いている仲間が、道をふさがないようにする
    await ev(`game.characters.forEach((c,i)=>i!==game.active&&c.position.set(-24+i,0,0))`);
    await ev("game.villagers.list.forEach(v=>Object.assign(v,{greeting:1e9,friend:{x:v.x,z:v.z+1}}))");
    await ev(`(()=>{const b=game.features.get('bugs').list.find(b=>b.fled===null);
      const gap=(x,z,o)=>'r' in o?Math.hypot(x-o.x,z-o.z)-o.r:Math.hypot(Math.max(o.minX-x,0,x-o.maxX),Math.max(o.minZ-z,0,z-o.maxZ));
      const solid=[...game.obstacles,...game.cars.flatMap(c=>c.circles)];
      const open=a=>{for(let d=0.8;d<=3.3;d+=0.1){const x=b.x+Math.sin(a)*d,z=b.z+Math.cos(a)*d;if(solid.some(o=>gap(x,z,o)<0.4)||game.villagers.circles.some(o=>gap(x,z,o)<1.2))return false}return true};
      const a=Array.from({length:32},(_,i)=>i*Math.PI/16).find(open);
      ${me}.position.set(b.x+Math.sin(a)*3.2,0,b.z+Math.cos(a)*3.2);
      Object.assign(game.view,{yaw:a,pitch:0.45,target:null,sinceDrag:0});window.__bug=b})()`);
    await adv(0.1);
  };
  const walk = async (run) => {
    if (!phone) {
      if (run) await down("ShiftLeft", "Shift");
      await down("KeyW", "w");
      return async () => {
        await up("KeyW", "w");
        if (run) await up("ShiftLeft", "Shift");
      };
    }
    const [x, y] = await middleOf("#stick");
    await touch("touchStart", [[1, x, y]]);
    await touch("touchMove", [[1, x, y - (run ? 60 : 30)]]);
    return () => touch("touchEnd", []);
  };
  await approach();
  check("離れている間は、ジャンプのボタンのまま", (await text(phone ? "jump" : "space-does")) === "ジャンプ");
  let stop = await walk(false);
  const reached = await until("game.features.get('bugs').action", 6);
  await stop();
  await adv(0.1);
  check("歩くと逃げずに近づけて、ボタンが「網をふる」になる", reached && (await text(phone ? "jump" : "space-does")) === "網をふる");
  await shot("4net");
  const behind = await ev("game.view.yaw");
  await ev("Object.assign(game.view,{yaw:game.view.yaw+1.2,target:null})");
  await adv(0.1);
  await shot("4net-side");
  await ev(`Object.assign(game.view,{yaw:${behind},target:null})`);
  const had = await count();
  await jump();
  await adv(0.2);
  check("網をふると捕まえて、図鑑に残る", (await count()) === had + 1, await text("toast"));
  await shot("5swing");
  check("捕まえたあと、ボタンはジャンプに戻る", (await text(phone ? "jump" : "space-does")) === "ジャンプ");

  check("しばらくすると、また虫が出る", await until("game.features.get('bugs').list.some(b=>b.fled===null)", 30));
  await approach();
  const kept = [await money(), await count()];
  stop = await walk(true);
  const fled = await until("window.__bug.fled!==null", 4);
  await stop();
  check("走って近づくと逃げられ、お金も図鑑も減らない",
    fled && (await money()) === kept[0] && (await count()) === kept[1], await text("toast"));

  // 貝ひろい
  await ev("window.__beach=game.areas.find(a=>a.id==='beach')");
  const shellStart = await ev("(({x,z})=>({x,z}))(__beach.missions.find(m=>m.title==='貝ひろい').start)");
  await go(shellStart.x, shellStart.z - 3);
  await adv(0.3);
  await go(shellStart.x, shellStart.z);
  check("貝ひろいが始まる", await until("game.board.active&&game.board.mission.title==='貝ひろい'", 3));
  const shells = await count();
  await ev(`(()=>{const t=game.board.targets[0];${me}.position.set(t.x,0,t.z)})()`);
  await adv(0.3);
  check("貝ひろいで拾った貝が、図鑑に残る", (await count()) === shells + 1, await text("toast"));
  await ev("game.board.cancel()");
  await adv(0.3);

  // 大きな森の、虫の数と描く量
  const forest = await ev("(({center,roads})=>({center,at:roads[0].points[20]}))(game.areas.find(a=>a.id==='forest'))");
  await go(forest.at.x, forest.at.z);
  await adv(0.3);
  check("大きな森にも虫が出る", await until("game.features.get('bugs').list.length>0", 20));
  await adv(8);
  await ok("大きな森の虫は、1匹まで", "game.features.get('bugs').list.filter(b=>b.fled===null).length<=1");
  await ev(`(()=>{const b=game.features.get('bugs').list[0];${me}.position.set(b.x+1,0,b.z+1);Object.assign(game.view,{yaw:0.8,pitch:0.4,target:null})})()`);
  const level = await ev("game.quality.level");
  await ev(`game.quality.level=${LEVELS.length - 1};game.quality.apply(${JSON.stringify(LEVELS[0])})`);
  await adv(0.1);
  await draw();
  const ratio = (await ev("game.drawn.triangles")) / BASELINE;
  check(`虫と網がある森で描く三角形が、元の草原の${GROWTH}倍以下（${ratio.toFixed(2)}倍）`, ratio <= GROWTH);
  await shot("6forest");
  await ev(`game.quality.level=${level};game.quality.apply(${JSON.stringify(LEVELS)}[${level}])`);

  // 図鑑の画面
  const openBook = async () => {
    if (!phone) return tap("KeyB", "b");
    await press("#menu-button");
    const index = await ev("[...document.querySelectorAll('#menu button')].findIndex(b=>b.textContent==='図鑑')");
    await press("#menu button", index);
  };
  await openBook();
  await adv(0.2);
  const total = await count();
  await ok("図鑑が開き、すべての種類が並び、見つけていない物は影になる",
    `!document.getElementById('field-guide').hidden&&document.querySelectorAll('#field-guide li').length===${CREATURES.length}&&document.querySelectorAll('#field-guide li.unknown').length===${CREATURES.length - total}`);
  const fits = async (name) => {
    const bad = await ev(`(()=>{const s=document.getElementById('field-guide'),r=s.getBoundingClientRect(),bad=[];
      if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)bad.push('枠がはみ出し');
      if(s.scrollWidth>s.clientWidth+1)bad.push('横にはみ出し');
      for(const e of s.querySelectorAll('li,h3,p')){const q=e.getBoundingClientRect();if(q.right>r.right+.5||q.left<r.left-.5||e.scrollWidth>e.clientWidth+1)bad.push(e.textContent.slice(0,10))}
      const c=s.querySelector('button').getBoundingClientRect();if(c.width<40||c.height<40)bad.push('閉じるが小さい');
      s.scrollTop=1e5;const last=[...s.querySelectorAll('li')].pop().getBoundingClientRect();if(last.bottom>r.bottom+1)bad.push('最後まで送れない');s.scrollTop=0;
      return bad.join('、')})()`);
    check(`${name}で、図鑑がはみ出さない`, !bad, bad);
  };
  await fits(phone ? phone.join("x") : "PC");
  await shot("7book");
  if (phone) {
    for (const [width, height] of [[320, 568], [568, 320]]) {
      await cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
      await wait(300);
      await fits(`${width}x${height}`);
      await shot(`7book-${width}x${height}`);
      await press("#field-guide button");
      await adv(0.1);
      await press("#menu-button");
      await ok(`${width}x${height}で、「☰」の項目が画面に収まる`,
        "[...document.querySelectorAll('#menu button')].filter(b=>b.getClientRects().length).every(b=>{const r=b.getBoundingClientRect();return r.top>=0&&r.left>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5&&r.height>=40})");
      await press("#menu-button");
      await openBook();
      await adv(0.1);
    }
    await cmd("Emulation.setDeviceMetricsOverride", { width: phone[0], height: phone[1], deviceScaleFactor: 1, mobile: true });
    await press("#field-guide button");
  } else await tap("KeyB", "b");
  await adv(0.2);
  await ok("図鑑を閉じられる", "document.getElementById('field-guide').hidden");

  await reload();
  await adv(0.2);
  check("開き直しても、図鑑の中身が残る", (await count()) === total, `${await count()} / ${total}`);
}
