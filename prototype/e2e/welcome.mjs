// 始めの案内と場所の紹介。記録のない所から操作だけで最後まで進めること、飛ばす、見直す、記録のある人、部品との重なり。
import { meadow } from "../src/areas/meadow/area.js";
import { createPilot } from "./pilot.mjs";
import { door } from "./spots.mjs";

const { notice: BOARD, shop: SHOP } = meadow;

const PARTS = "#who-button,#menu-button,#map,#money,#mission-line>span,#mission-detail,#stick,#jump,#gas,#pedal,#prompt,#speed,#snack,#guide,#toast,#left .panel,#side,#characters,#turn";

/** 案内の札と、部品や操作中のキャラが映る範囲との重なり。 */
const OVERLAPS = `(()=>{game.camera.updateMatrixWorld();const card=document.getElementById('welcome').getBoundingClientRect();
  const hit=(l,t,r,b)=>card.left<r&&l<card.right&&card.top<b&&t<card.bottom;
  const bad=[...document.querySelectorAll('${PARTS}')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&getComputedStyle(e).visibility!=='hidden'&&hit(r.left,r.top,r.right,r.bottom)}).map(e=>e.id||e.className);
  const hero=game.characters[game.active].object,spots=[];
  for(const x of [-.4,.4])for(const z of [-.4,.4])for(const y of [0,1.2]){
    const p=hero.position.clone().set(hero.position.x+x,y,hero.position.z+z).project(game.camera);spots.push([(p.x+1)/2*innerWidth,(1-p.y)/2*innerHeight])}
  const xs=spots.map(p=>p[0]),ys=spots.map(p=>p[1]);
  if(hit(Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)))bad.push('キャラ');
  if(card.left<0||card.top<0||card.right>innerWidth+.5||card.bottom>innerHeight+.5)bad.push('はみ出し');
  return bad.join('、')})()`;

export default async function (tools) {
  const { adv, check, cmd, ev, go, middleOf, ok, phone, reload, shot, wait } = tools;
  const pilot = createPilot(tools);
  const press = async (selector) => {
    await ev(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'nearest'})`);
    const [x, y] = await middleOf(selector);
    if (phone) {
      await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 7, x, y }] });
      await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
    await wait(80);
    await adv(0.1);
  };
  const card = () => ev("(()=>{const c=document.getElementById('welcome');return c.getClientRects().length?c.querySelector('span').textContent:''})()");
  const says = async (name, words) => {
    const shown = await card();
    check(name, shown.includes(words), shown);
  };
  const current = () => ev("game.features.get('welcome').welcome.current");
  const quiet = () => ev("game.traffic.cars.length=0");
  /** 操作の案内（スマートフォンの始めの10秒）と知らせが消えるのを待つ。 */
  const settle = () => adv(phone ? 11 : 1);
  const startOver = async (records = {}) => {
    await ev(`localStorage.clear();Object.entries(${JSON.stringify(records)}).forEach(([k,v])=>localStorage.setItem(k,v))`);
    await reload();
    await quiet();
    await settle();
  };

  await quiet();
  await adv(0.5);
  if (phone) {
    await ok("操作の案内が出ている間は、始めの案内を重ねない", "!!document.getElementById('guide').getClientRects().length&&!document.getElementById('welcome').getClientRects().length");
  }
  await settle();
  await says("記録がないと、仲間が歩くことから案内する", "おさんぽ");
  await ok("話すのは、操作していない仲間", "(()=>{const who=document.querySelector('#welcome b').textContent;return who&&who!==game.characters[game.active].name})()");
  await shot("1walk");

  const start = await ev("(()=>{const p=game.characters[game.active].position;return {x:p.x,z:p.z}})()");
  await pilot.go({ x: start.x + 4, z: start.z }, { reach: 0.6 });
  await adv(0.2);
  check("歩くと、次の案内へ進む", (await current()) === "talk", await current());

  const resident = await ev("(()=>{const v=game.villagers.list.find(v=>v.post);return {x:v.x,z:v.z}})()");
  await pilot.go(resident, { reach: 1.4, seconds: 40 });
  await adv(0.5);
  check("町の人に近づくと、次の案内へ進む", (await current()) === "quest", await current());
  await adv(4);
  await says("依頼を1つやる案内が出る", "依頼を1つ");
  await shot("2quest");

  // 町の人のそばを離れ、黄色い光の依頼を終える
  const light = await ev("(()=>{const s=game.board.mission.start;return {x:s.x,z:s.z}})()");
  await pilot.go(light, { until: "game.board.active", seconds: 60 });
  await ok("依頼を始められる", "game.board.active");
  await adv(0.2);
  check("依頼の間は、案内を出さない", (await card()) === "", await card());
  for (let i = 0; i < 12 && await ev("game.board.active"); i++) {
    const target = await ev("(()=>{const t=game.board.targets.find(t=>!t.hidden)??game.board.targets[0];return {x:t.x,z:t.z}})()");
    await pilot.go(target, { until: `!game.board.active||!game.board.targets.some(t=>t.x===${target.x}&&t.z===${target.z})`, seconds: 60 });
  }
  await adv(4);
  check("依頼を1つ終えると、次の案内へ進む", (await current()) === "car", await current());
  await says("車に乗る案内が出る", "車に");

  await pilot.go(door, { reach: 0.6, seconds: 60 });
  await adv(0.5);
  await pilot.use();
  await adv(0.5);
  await ok("車に乗れる", "game.driving>=0");
  check("乗ると、次の案内へ進み、運転中は出さない", (await current()) === "board" && (await card()) === "", `${await current()} ${await card()}`);
  await pilot.use();
  await adv(2);
  await ok("降りられる", "game.driving<0");
  await pilot.go(BOARD, { reach: 0.6, seconds: 60 });
  await adv(4);
  await says("掲示板の案内が出る", "掲示板");
  await shot("3board");
  await pilot.use();
  await adv(0.3);
  await ok("掲示板が開く", "game.notice.open");
  await shot("4review");
  await ok("掲示板の先頭に、始めの案内の見直しがあり、押す所は40px以上", "(()=>{const b=document.querySelector('#notice li.welcome-row button');return b&&b.getBoundingClientRect().height>=39.5})()");
  await press("#notice-close");
  await adv(4);
  await says("最後まで進むと、終わりの一言が出る", "ばっちり");
  await adv(60);
  await reload();
  await quiet();
  await settle();
  await adv(1);
  check("終えた案内は、開き直しても出ない", !(await card()).includes("おさんぽ") && (await current()) === null, await card());

  await startOver();
  await says("記録を消すと、また始めから出る", "おさんぽ");
  await press("#welcome button");
  check("「とばす」で消える", (await card()) === "", await card());
  await reload();
  await quiet();
  await settle();
  await adv(40);
  check("飛ばすと、開き直しても出ない", (await card()) === "" && (await current()) === null, await card());

  await go(BOARD.x, BOARD.z);
  await adv(4);
  await pilot.use();
  await adv(0.2);
  await press("#notice li.welcome-row button");
  await adv(4);
  await ok("見直すと掲示板が閉じ、最初から案内する", "!game.notice.open&&game.features.get('welcome').welcome.current==='walk'");
  await says("見直しの案内が出る", "おさんぽ");

  for (const [name, records] of [["お金の記録", { "chiikawa-town": "{\"money\":100}" }], ["引き出しの記録", { "chiikawa-town:rooms": "{}" }]]) {
    await startOver(records);
    await adv(1);
    check(`${name}がある人には、始めの案内が出ない`, (await card()) === "" && (await current()) === null, await card());
  }

  await go(SHOP.x, SHOP.z - 2);
  await adv(0.5);
  await says("お店に初めて近づくと、一言で紹介する", "お店");
  await ok("紹介の札には、押す所がない", "!document.querySelector('#welcome button').getClientRects().length");
  await shot("5place");
  await adv(8);
  check("紹介は、しばらくで消える", (await card()) === "", await card());
  await go(start.x, start.z);
  await adv(40);
  await go(SHOP.x, SHOP.z - 2);
  await adv(0.5);
  check("同じ場所は、2度紹介しない", !(await card()).includes("お店"), await card());

  const restart = () => ev("Object.assign(game.features.get('welcome').welcome,{showing:null,placeLeft:0,gap:999})");
  for (const [width, height] of phone ? [phone, [320, 568], [568, 320]] : [await ev("[innerWidth,innerHeight]")]) {
    if (phone) await cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
    await wait(200);
    await startOver();
    await ev("Object.assign(game.features.get('welcome').welcome,{gap:999})");
    for (const [name, prepare] of [
      ["歩き", ""],
      ["車のそば", `game.characters[game.active].position.set(${door.x},0,${door.z});game.shop.snackLeft=60`],
    ]) {
      if (prepare) await ev(prepare);
      await adv(3);
      await restart();
      await adv(0.3);
      const size = `${width}x${height} ${name}`;
      check(`${size}：案内が出る`, (await card()) !== "");
      const bad = await ev(OVERLAPS);
      check(`${size}：案内が、ボタン、地図、依頼の1行、キャラに重ならず画面に収まる`, !bad, bad);
      await ok(`${size}：「とばす」は40px以上`, "(()=>{const r=document.querySelector('#welcome button').getBoundingClientRect();return r.width>=40&&r.height>=40})()");
      await shot(`6layout-${width}x${height}-${prepare ? "car" : "walk"}`);
    }
    await ev("Object.assign(game.features.get('welcome').welcome,{state:'active',achieved:new Set(['walk','talk','quest','car']),showing:null})");
    await adv(0.3);
    const bad = await ev(OVERLAPS);
    check(`${width}x${height} いちばん長いせりふの案内が重ならない`, (await card()) !== "" && !bad, bad);
  }
}
