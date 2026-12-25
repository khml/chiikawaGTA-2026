// 大きな地図で行き先を選び、案内に沿って歩きと車で着くまでを、キー（PC）かタッチ（スマートフォン）の操作で行う。
// あわせて、地図の収まりと印の押し分け、道をそれたときの求め直し、依頼の行き先への案内を確かめる。
import { spilled } from "./fits.mjs";

export default async function ({ adv, brief, check, cmd, down, ev, go, middleOf, ok, phone, shot, tap, up, wait }) {
  const touch = async (type, points) => {
    await cmd("Input.dispatchTouchEvent", { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
    await wait(30);
  };
  const click = async ([x, y]) => {
    if (phone) {
      await touch("touchStart", [[7, x, y]]);
      await touch("touchEnd", []);
    } else {
      for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
    await wait(60);
  };
  const press = async (selector, index) => click(await middleOf(selector, index));
  const route = "game.features.get('route')";
  const me = "game.characters[game.active]";
  const text = (selector) => ev(`document.querySelector('${selector}').textContent`);
  const at = () => ev(`(()=>{const p=game.driving<0?${me}.position:game.cars[game.driving].state;return {x:p.x,z:p.z}})()`);
  const gapTo = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
  const indexOf = (selector, label) => ev(`[...document.querySelectorAll('${selector}')].findIndex(b=>b.textContent.includes('${label}'))`);

  async function openMap() {
    if (phone) {
      await press("#map");
      await press("#route-open");
    } else await tap("KeyV", "v");
    await adv(0.1);
    await wait(100);
  }
  const screenOf = (p) => ev(`${route}.screenOf({x:${p.x},z:${p.z}})`);
  const placeOf = (label) => ev(`(()=>{const p=${route}.places().find(o=>o.label==='${label}');return p&&{x:p.x,z:p.z}})()`);

  /** 地図の印を押し、重なっていたら一覧から選ぶ。 */
  async function choose(label) {
    await click(await screenOf(await placeOf(label)));
    const choice = await indexOf("#route-map .choices button", label);
    if (choice >= 0) await press("#route-map .choices button", choice);
  }

  async function fits(name) {
    await ok(`${name}：地図の画面がはみ出さない`, `(()=>{const r=document.getElementById('route-map').getBoundingClientRect();
      return r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&
        [...document.querySelectorAll('#route-map button')].filter(b=>b.offsetParent&&!b.closest('.choices')).every(b=>{const q=b.getBoundingClientRect();
          return q.width>=40&&q.height>=40&&q.left>=0&&q.right<=innerWidth+1&&q.bottom<=innerHeight+1})&&document.querySelector('#route-map .tools .go').getBoundingClientRect().height<=60&&
        document.querySelector('#route-map canvas').getBoundingClientRect().height>=150})()`);
    const wide = await ev(spilled("#route-map"));
    check(`${name}：文字が枠からはみ出さない`, !wide, wide);
  }

  /** 画面に映っている印を順に押し、どれも選べることを確かめる。 */
  async function separable(name) {
    const marks = await ev(`(()=>{const c=document.querySelector('#route-map canvas').getBoundingClientRect();
      return ${route}.places().map(p=>({label:p.label,at:${route}.screenOf(p)}))
        .filter(({at:[x,y]})=>x>c.left+4&&x<c.right-4&&y>c.top+4&&y<c.bottom-4)})()`);
    const missed = [];
    for (const { label } of marks) {
      // 一覧の出し入れで地図の高さが変わるので、押す直前に位置を取り直し、選択は消しておく
      await press("#route-map .chips button", 0);
      await press("#route-map .chips button", 0);
      const where = await screenOf(await placeOf(label));
      const inside = await ev(`document.elementFromPoint(${where[0]},${where[1]})?.tagName==='CANVAS'`);
      if (!inside) continue;
      await click(where);
      const shown = await ev("document.querySelector('#route-map .info').textContent+[...document.querySelectorAll('#route-map .choices button')].map(b=>b.textContent).join()");
      // 一覧が隠れていると、重なった印を選び直せない
      const reachable = await ev(`(()=>{const b=document.querySelector('#route-map .choices button');if(!b)return true;
        const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))&&
        b.contains(document.elementFromPoint(r.left+r.width/2,r.bottom-3))})()`);
      if (!shown.includes(label) || !reachable) missed.push(label);
    }
    check(`${name}：映っている印（${marks.length}こ）を押し分けられる`, marks.length >= 3 && !missed.length, missed.join(" "));
  }

  await ev("game.clock.set(0);game.views.forEach(v=>v.traffic.cars.length=0)");
  await go(2, -4);
  await adv(0.3);
  // 小さい地図を押すと世界全体になり、大きな地図を開くボタンが出る
  await press("#map");
  await ok("小さい地図を押すと、ボタンが出る", "game.features.get('route')&&!document.getElementById('route-open').hidden");
  // 流れの全部を行う画面で、狭い画面の分も見る。画面を替えずに開いた時の収まりは、それぞれの画面の確認で見る
  const sizes = brief ? [phone] : phone ? [[320, 568], [568, 320], phone] : [];
  for (const [width, height] of sizes) {
    await cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
    await wait(200);
    await ok(`${width}x${height}：ボタンが画面に収まり、地図や「☰」と重ならない`, `(()=>{const r=document.getElementById('route-open').getBoundingClientRect();
      const hit=id=>{const q=document.getElementById(id).getBoundingClientRect();return q.width&&r.left<q.right&&q.left<r.right&&r.top<q.bottom&&q.top<r.bottom};
      return r.height>=40&&r.left>=0&&r.right<=innerWidth&&!hit('map')&&!hit('menu-button')&&!hit('money')})()`);
    await shot(`0button-${width}x${height}`);
  }
  await press("#map");
  await ok("もう一度押すと元の地図に戻り、ボタンが消える", "document.getElementById('route-open').hidden");
  if (phone) await ok("「☰」に項目を足さない", "![...document.querySelectorAll('#menu button')].some(b=>b.textContent.includes('地図'))");
  await openMap();
  await ok("地図の画面が開き、町の時間が止まる", `!document.getElementById('route-map').hidden&&${route}.open`);
  await fits("開いた画面");
  await shot("1map");
  await ok("店、部屋、住人、依頼、釣り場が出る", `['shop','room','resident','quest','fishing'].every(k=>${route}.places().some(p=>p.kind===k))`);
  await press("#route-map .chips button", 1);
  await ok("種類を押すと、その印が消える", `!${route}.places().some(p=>p.kind==='room')&&${route}.places().length>0`);
  await press("#route-map .chips button", 1);

  const before = await ev(`${route}.screenOf({x:0,z:0})`);
  const box = await ev("(()=>{const r=document.querySelector('#route-map canvas').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
  if (phone) {
    await touch("touchStart", [[1, ...box]]);
    await touch("touchMove", [[1, box[0] + 50, box[1]]]);
    await touch("touchEnd", []);
  } else {
    await cmd("Input.dispatchMouseEvent", { type: "mousePressed", x: box[0], y: box[1], button: "left", clickCount: 1 });
    await cmd("Input.dispatchMouseEvent", { type: "mouseMoved", x: box[0] + 50, y: box[1], button: "left", buttons: 1 });
    await cmd("Input.dispatchMouseEvent", { type: "mouseReleased", x: box[0] + 50, y: box[1], button: "left", clickCount: 1 });
  }
  await wait(100);
  const after = await ev(`${route}.screenOf({x:0,z:0})`);
  check("地図を指やマウスで動かせる", after[0] - before[0] > 30, `${before} → ${after}`);
  const span = () => ev(`${route}.screenOf({x:10,z:0})[0]-${route}.screenOf({x:0,z:0})[0]`);
  const usual = await span();
  await press("#route-map .tools button", await indexOf("#route-map .tools button", "＋"));
  check("広げられる", (await span()) > usual * 1.3);
  await press("#route-map .tools button", await indexOf("#route-map .tools button", "－"));
  check("縮められる", Math.abs((await span()) - usual) < 1);
  await press("#route-map .tools button", await indexOf("#route-map .tools button", "現在地"));

  if (phone) {
    for (const [width, height] of sizes) {
      await cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
      await ev("dispatchEvent(new Event('resize'))");
      await wait(200);
      await fits(`${width}x${height}`);
      await separable(`${width}x${height}`);
      await shot(`2marks-${width}x${height}`);
    }
  } else await separable("PC");
  if (brief) {
    // 印を置くとボタンが増えて並びが変わる。着くまでの案内の計算は、画面の大きさを使わない
    await click(await ev("(()=>{const r=document.querySelector('#route-map canvas').getBoundingClientRect();return [r.left+r.width*.3,r.top+r.height*.3]})()"));
    await ok("何もない所を押すと、印が置ける", `Boolean(${route}.pin)`);
    await fits("印を置いたあと");
    await press("#route-map .tools .go");
    await adv(0.3);
    await ok("案内を始めると地図が閉じ、足元の矢印と小さい地図の線が出る", `!${route}.open&&${route}.arrows>0&&${route}.guidance.points.length>1`);
    return;
  }

  // 歩き
  await press("#route-map .chips button", 0);
  await press("#route-map .chips button", 0);
  const pond = await placeOf("まんなか町の池");
  await choose("まんなか町の池");
  check("印を押すと、行き先の名前が出る", (await text("#route-map .info")).includes("まんなか町の池"), await text("#route-map .info"));
  await press("#route-map .tools .go");
  await adv(0.3);
  await ok("案内を始めると地図が閉じ、足元の矢印と小さい地図の線が出る", `!${route}.open&&${route}.arrows>0&&game.features.get('route').guidance.points.length>1`);
  // 写真は、案内の先を向いて撮る
  await ev(`(()=>{const p=${me}.position,t=${route}.guidance.points.find(o=>Math.hypot(o.x-p.x,o.z-p.z)>2)??${route}.guidance.goal;
    ${me}.object.rotation.y=Math.atan2(t.x-p.x,t.z-p.z);game.view.yaw=Math.atan2(p.x-t.x,p.z-t.z);game.view.pitch=.5;game.view.sinceDrag=0})()`);
  await adv(4);
  await shot("3walk");
  await ev("game.clock.set(300)");
  await adv(1);
  await shot("4night");
  await ev("game.clock.set(0)");
  await adv(0.3);

  const start = await at();
  await go(start.x - 9, start.z - 6);
  await adv(0.5);
  await ok("道をそれると、いる所から求め直す", `(()=>{const p=${route}.guidance.points[0],q=${me}.position;return Math.hypot(p.x-q.x,p.z-q.z)<6})()`);

  /** 案内の線の、少し先の点。 */
  const ahead = (far) => ev(`(()=>{const g=${route}.guidance,p=game.driving<0?${me}.position:game.cars[game.driving].state;
    const t=g.points?.find(o=>Math.hypot(o.x-p.x,o.z-p.z)>${far})??g.goal;return t&&{x:t.x,z:t.z}})()`);
  const guiding = () => ev(`Boolean(${route}.guidance.destination)`);

  let stick;
  const hold = async (dx, dy) => {
    const [x, y] = stick ?? (stick = await ev("[90,innerHeight-90]"));
    if (!hold.on) await touch("touchStart", [[3, x, y]]);
    hold.on = true;
    await touch("touchMove", [[3, x + dx, y + dy]]);
  };
  const release = async () => {
    if (hold.on) await touch("touchEnd", []);
    hold.on = false;
  };

  if (phone) await hold(0, -45);
  else await down("KeyW", "w");
  for (let i = 0; i < 300 && (await guiding()); i++) {
    const [p, t] = [await at(), await ahead(1)];
    // 視点を回すのはドラッグと同じ。前へ進む向きを、案内の先へ合わせる
    if (t) await ev(`game.view.yaw=${Math.atan2(p.x - t.x, p.z - t.z)};game.view.sinceDrag=0`);
    await adv(0.15);
  }
  if (phone) await release();
  else await up("KeyW", "w");
  await adv(0.3);
  check("歩いて案内に沿って着くと、案内と矢印が消える",
    !(await guiding()) && (await ev(`${route}.arrows`)) === 0 && gapTo(await at(), pond) < 2.5, JSON.stringify(await at()));
  await ok("着いたことを知らせる", "document.getElementById('toast').textContent.includes('着いた')");

  // 車。何もない道の上を押して、印を置く
  const car = await ev("({x:game.cars[0].state.x,z:game.cars[0].state.z})");
  await go(car.x + 1.3, car.z);
  await adv(0.3);
  if (phone) await press("#prompt");
  else await tap("KeyE", "e");
  await adv(0.5);
  await ok("車に乗れる", "game.driving===0");
  await openMap();
  await ok("運転中も地図を開ける", `${route}.open`);
  // 通路の途中には、ほかの印がない。地図は横長なので、東西の通路を選ぶ
  const goal = await ev("(()=>{const p=game.areas[0].passages.find(l=>Math.abs(l.at(-1).x)>Math.abs(l.at(-1).z))[7];return {x:p.x,z:p.z}})()");
  await press("#route-map .tools button", await indexOf("#route-map .tools button", "－"));
  await press("#route-map .tools button", await indexOf("#route-map .tools button", "－"));
  check("印を置く所が地図に映る", await ev(`(()=>{const [x,y]=${route}.screenOf({x:${goal.x},z:${goal.z}});return document.elementFromPoint(x,y)?.tagName==='CANVAS'})()`));
  await click(await screenOf(goal));
  await ok("何もない所を押すと、印が置ける", `Boolean(${route}.pin)`);
  await shot("5pin");
  if (phone) {
    // 印を置くとボタンが増え、並びが変わる
    for (const [width, height] of [[320, 568], [568, 320], phone]) {
      await cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
      await ev("dispatchEvent(new Event('resize'))");
      await wait(200);
      await fits(`印を置いたあとの${width}x${height}`);
      if (width === 320) await ok("印を置いたあとの320x568：下のボタンの文字が、どれも1行に収まる",
        "[...document.querySelectorAll('#route-map .tools button')].filter(b=>b.offsetParent).every(b=>b.getBoundingClientRect().height<=44)");
    }
  } else await fits("印を置いたあと");
  await press("#route-map .tools .go");
  await adv(0.3);
  await shot("6drive");
  const pin = await ev(`${route}.pin`);
  for (let i = 0; i < 500 && (await guiding()); i++) {
    const [p, t] = [await at(), await ahead(4.5)];
    if (!t) break;
    const { heading, speed } = await ev("game.cars[0].state");
    const turn = Math.atan2(Math.sin(Math.atan2(t.x - p.x, t.z - p.z) - heading), Math.cos(Math.atan2(t.x - p.x, t.z - p.z) - heading));
    const fast = speed > (Math.abs(turn) > 0.4 ? 2.5 : 6);
    if (phone) await hold(-Math.max(-1, Math.min(1, turn * 2)) * 40, fast ? -2 : -40);
    else {
      await (fast ? up("KeyW", "w") : down("KeyW", "w"));
      await (turn > 0.08 ? down("KeyA", "a") : up("KeyA", "a"));
      await (turn < -0.08 ? down("KeyD", "d") : up("KeyD", "d"));
    }
    await adv(0.1);
  }
  if (phone) await release();
  else for (const [code, key] of [["KeyW", "w"], ["KeyA", "a"], ["KeyD", "d"]]) await up(code, key);
  check("車で案内に沿って着くと、案内が消える", !(await guiding()) && gapTo(await at(), pin) < 7, JSON.stringify([await at(), pin]));

  // 依頼の行き先。車を降りて、最初の依頼の光に入る
  await ev("game.cars[0].state.speed=0");
  await adv(0.5);
  if (phone) await press("#prompt");
  else await tap("KeyE", "e");
  await adv(1);
  const light = await ev("(()=>{const p=game.board.mission.start;return {x:p.x,z:p.z}})()");
  await go(light.x, light.z);
  await adv(0.5);
  await ok("依頼が始まる", "game.board.active");
  await openMap();
  await ok("依頼の途中も地図を開ける", `${route}.open`);
  await press("#route-map .choices button", await indexOf("#route-map .choices button", "依頼の行き先"));
  await adv(0.3);
  await ok("依頼の行き先へ案内できる", `${route}.guidance.destination?.stay&&${route}.arrows>0`);
  const next = await ev("(()=>{const p=game.board.targets[0];return {x:p.x,z:p.z}})()");
  await go(next.x, next.z);
  await adv(0.5);
  await ok("依頼の次の行き先へ、案内が切り替わる",
    `(()=>{const g=${route}.guidance;return !game.board.active||Boolean(g.destination&&g.goal&&Math.hypot(g.goal.x-(${next.x}),g.goal.z-(${next.z}))>1)})()`);
}
