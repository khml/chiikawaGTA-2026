// カメラを構えて撮り、見返し、消し、おうちに飾る。PCはキーとマウス、スマホは指で行う。
import { meadow } from "../src/areas/meadow/area.ts";
import { PHOTO_MAX } from "../src/photos.ts";
import { covered, crowding, spilled } from "./fits.mjs";

const home = meadow.landmarks.find(({ kind }) => kind === "home");
const DOOR = { x: home.x, z: home.z + home.r + 0.6 };

// 通信の手段を包んで数える。blob と data は、ページの中で閉じる読み込みなので数えない
const WATCH = `(()=>{window.__sent=[];const note=(u)=>/^(blob|data):/.test(u)||window.__sent.push(String(u));
  const wrap=(o,k)=>{const f=o[k];o[k]=function(...a){note(k==='open'?a[1]:a[0]);return f.apply(this,a)}};
  wrap(window,'fetch');wrap(XMLHttpRequest.prototype,'open');wrap(navigator,'sendBeacon');
  window.WebSocket=new Proxy(WebSocket,{construct(T,a){note(a[0]);return new T(...a)}});
  new PerformanceObserver((list)=>list.getEntries().forEach(({name})=>/^(https?|wss?):/.test(name)&&note(name))).observe({type:'resource'})})()`;

const NO_STORAGE = `Object.defineProperty(window,"localStorage",{get(){throw new DOMException("使えません","SecurityError")}})`;

/** 写真の色の散らばりと、画面の部品に塗った目印の色（赤紫）の画素の数。 */
const develop = (data) => `(async()=>{const i=new Image();i.src=${data};await i.decode();
  const c=Object.assign(document.createElement('canvas'),{width:i.width,height:i.height}).getContext('2d');c.drawImage(i,0,0);
  const p=c.getImageData(0,0,i.width,i.height).data;const colors=new Set();let marked=0,dark=0;
  for(let k=0;k<p.length;k+=4){const [r,g,b]=p.slice(k,k+3);colors.add((r>>4)*256+(g>>4)*16+(b>>4));if(r>220&&b>220&&g<40)marked++;if(r+g+b<30)dark++}
  return {width:i.width,height:i.height,colors:colors.size,marked,dark:dark/(p.length/4)}})()`;

export default async function ({ adv, brief, check, cmd, down, draw, ev, middleOf, ok, phone, reload, shot, tap, up, wait }) {
  const press = async (selector, index = 0) => {
    await ev(`document.querySelectorAll(${JSON.stringify(selector)})[${index}].scrollIntoView({block:'nearest'})`);
    const [x, y] = await middleOf(selector, index);
    if (phone) {
      await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 7, x, y }] });
      await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      for (const type of ["mousePressed", "mouseReleased"]) {
        await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
      }
    }
    await wait(80);
    await adv(0.1);
  };
  const raise = async () => {
    if (!phone) await tap("KeyP", "p");
    else {
      await press("#menu-button");
      await press("#menu button:not([hidden])", await ev("[...document.querySelectorAll('#menu button:not([hidden])')].findIndex(b=>b.textContent==='写真を撮る')"));
    }
    await adv(0.3);
  };
  const open = () => ev("!document.getElementById('photo').hidden");
  const count = () => ev("game.album.list.length");
  const measure = async (data) => (await cmd("Runtime.evaluate",
    { expression: develop(data), awaitPromise: true, returnByValue: true })).result.value;

  await cmd("Page.addScriptToEvaluateOnNewDocument", { source: WATCH });
  await reload();
  if (phone) await ev("dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch'}))");
  await ev("game.traffic.cars.length=0");
  await adv(0.5);

  const distance = await ev("game.view.distance");
  await ev("game.view.yaw=2");
  await raise();
  check("カメラを構えられる", await open());
  await adv(1);
  await ok("構えると、操作中のキャラがカメラのほうを向く",
    "Math.abs(Math.atan2(Math.sin(game.characters[game.active].object.rotation.y-game.view.yaw),Math.cos(game.characters[game.active].object.rotation.y-game.view.yaw)))<0.1");
  await ok("構えている間は、地図や案内が消える", "['map','mission','help','characters','menu-button'].every(id=>!document.getElementById(id).getClientRects().length)");
  check("構えているときの部品は、はみ出さず、重ならない", !(await ev(crowding("#photo button"))), await ev(crowding("#photo button")));
  await shot("0camera");

  const view = () => ev("JSON.stringify([game.view.yaw.toFixed(2),game.view.distance.toFixed(2)])");
  const first = await view();
  await press("#photo-left");
  await press("#photo-near");
  const [yaw, near] = JSON.parse(await view());
  check("向きと近さを変えられる", yaw !== JSON.parse(first)[0] && near < Number(JSON.parse(first)[1]), [first, yaw, near]);
  await press("#photo-far");

  const stood = await ev("JSON.stringify(game.characters[game.active].position.toArray())");
  if (!phone) {
    await down("KeyW", "w");
    await adv(0.5);
    await up("KeyW", "w");
    check("構えている間は、歩かない", stood === (await ev("JSON.stringify(game.characters[game.active].position.toArray())")));
  }

  const bone = (name) => ev(`game.characters[game.active].object.getObjectByName('${name}').quaternion.toArray().map(v=>v.toFixed(2)).join()`);
  const rest = await bone("LegL");
  await press("#photo-poses button", 2);
  await adv(1);
  const sat = await bone("LegL");
  await adv(1);
  check("すわると足を前へ出し、時間がたっても回り続けない", sat !== rest && sat === (await bone("LegL")), [rest, sat, await bone("LegL")]);
  await shot("1sit");
  await press("#photo-poses button", 1);
  let top = 0;
  for (let i = 0; i < 8; i++) {
    await adv(0.1);
    top = Math.max(top, await ev("game.characters[game.active].position.y"));
  }
  check("跳ぶを選ぶと、跳び上がる", top > 0.2, top);
  await press("#photo-poses button", 0);
  await adv(1);
  await shot("2wave");

  await ev("document.querySelectorAll('#photo button, #photo-frame, #photo-note').forEach(e=>e.style.background='#ff00ff')");
  await press("#photo-shoot");
  const made = await measure("game.album.list[0].data");
  check("撮った写真は、長い辺が320で、真っ黒でも単色でもない", made.width === 320 && made.height === 240 && made.colors > 20 && made.dark < 0.5, JSON.stringify(made));
  check("写真に、画面の部品が写らない", made.marked === 0, JSON.stringify(made));
  await ev("document.querySelectorAll('#photo button, #photo-frame, #photo-note').forEach(e=>e.style.background='')");
  if (!phone) {
    await tap("Space", " ");
    check("Spaceでも撮れる", (await count()) === 2);
  } else await press("#photo-shoot");

  await ev(`(()=>{const data=game.album.list[0].data;while(game.album.list.length<${PHOTO_MAX})game.album.add(data)})()`);
  const ids = () => ev("game.album.list.map(p=>p.id).join()");
  const before = (await ids()).split(",");
  await press("#photo-shoot");
  await ok("12枚のときに撮ると、消す1枚を選ぶ画面になる", "!document.getElementById('album').hidden&&document.getElementById('album-guide').textContent.includes('消す1枚')");
  check("選ぶまでは、どれも消えない", (await ids()) === before.join());
  check("アルバムの部品は、はみ出さず、重ならない", !(await ev(crowding("#album button"))), await ev(crowding("#album button")));
  await shot("3full");
  await press("#album-list button", 2);
  await press("#album-replace");
  const after = (await ids()).split(",");
  check("選んだ1枚だけが入れ替わる", after.length === PHOTO_MAX && after.every((id, i) => (id === before[i]) === (i !== 2)), [before, after]);

  await press("#photo-album");
  await press("#album-list button", 1);
  await ok("選んだ写真を大きく見られて、端末へ保存するボタンがある", "document.getElementById('album-image').getClientRects().length>0&&document.getElementById('album-download').getClientRects().length>0");
  check("大きい写真の画面も、はみ出さず、重ならない", !(await ev(crowding("#album button"))), await ev(crowding("#album button")));
  await shot("4one");
  await press("#album-delete");
  check("写真を消せる", (await count()) === PHOTO_MAX - 1);
  await press("#album-close");
  await press("#photo-close");
  check("やめると、元の画面と距離に戻る", !(await open()) && (await ev("game.view.distance")) === distance);
  await ok("やめると、地図がまた出て、姿も戻る", `document.getElementById('map').getClientRects().length>0`);

  await ev(`game.characters[game.active].position.set(${DOOR.x},0,${DOOR.z})`);
  await adv(0.5);
  if (phone) await press("#prompt");
  else await tap("KeyE", "e");
  await adv(1);
  await raise();
  check("おうちの中でも撮れる", await open());
  await press("#photo-shoot");
  await press("#photo-close");

  if (phone) await press("#decorate");
  else await tap("KeyG", "g");
  await adv(0.3);
  const button = (panel, name) => ev(`[...document.querySelectorAll('${panel} button')].findIndex(b=>b.querySelector('b')?.textContent==='${name}')`);
  await press("#decor-items button", await button("#decor-items", "左の壁"));
  const hidden = await ev(covered("#decor button"));
  check("写真の入った一覧のどのボタンも、送ると、ほかの部品に隠れずに押せる", !hidden, hidden);
  const wide = await ev(spilled("#decor"));
  check("写真の入った一覧の文字が枠からはみ出さない", !wide, wide);
  await press("#decor-items button", await button("#decor-items", "写真1"));
  const hung = () => ev("!!game.characters[game.active].object.parent.getObjectByName('photo-wall-left')");
  check("壁に写真を飾れる", (await hung()) && (await ev("game.album.walls['wall-left']===game.album.list[0].id")));
  await press("#decor-close");
  await ev("game.view.yaw=0.35");
  await adv(1);
  await draw();
  await shot("5wall");

  // 記録が残るかどうかは、画面の大きさを使わない
  if (!brief) {
    await reload();
    await adv(0.2);
    check("開き直しても、撮った写真と飾りが残る", (await count()) === PHOTO_MAX && (await ev("game.album.walls['wall-left']===game.album.list[0].id")));
  }
  check("撮る、残す、飾る間に、外への通信が起きない", (await ev("window.__sent.join()")) === "", await ev("window.__sent.join()"));

  if (!phone) {
    await ev("game.characters[game.active].position.copy(game.cars[0].object.position)");
    await adv(0.3);
    await tap("KeyE", "e");
    await adv(1);
    await raise();
    check("運転中は構えられない", (await ev("game.driving>=0")) && !(await open()));
  }

  await cmd("Page.addScriptToEvaluateOnNewDocument", { source: NO_STORAGE });
  await reload();
  if (phone) await ev("dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch'}))");
  await adv(0.3);
  await raise();
  await press("#photo-shoot");
  await ok("保存を使えなくても撮れて、消えることを知らせる", "game.album.list.length===1&&document.getElementById('photo-note').textContent.includes('閉じると写真が消えます')");
  const note = await ev(crowding("#photo-note,#photo button"));
  check("消えることの知らせが、はみ出さず、ボタンに重ならない", !note, note);
  await press("#photo-album");
  await ok("保存を使えなくても、撮った写真を見返せる", "document.querySelectorAll('#album-list img').length===1&&!document.getElementById('album-unsaved').hidden");
  const album = await ev(crowding("#album button,#album-unsaved"));
  check("消えることの一文が増えても、アルバムの部品は、はみ出さず、重ならない", !album, album);
}
