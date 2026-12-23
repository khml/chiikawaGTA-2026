// スマートフォンの丸いボタンと「☰」。しまった操作が指で使えることと、4つの大きさでの部品の収まり。
// PCの画面では、顔の絵を描かないことと、途中でタッチに替えた場合だけを確かめる。
import { meadow } from "../src/areas/meadow/area.js";
import { ROOM, ROOM_DOOR } from "../src/room.ts";
import { door } from "./spots.mjs";

const { roadside, shop: SHOP } = meadow;
const home = meadow.landmarks.find(({ kind }) => kind === "home");

/** 指で押せる部品。 */
const PRESSED = "#who-button,#menu-button,#mission-line,#map,#prompt,#stick,#jump,#gas,#pedal,#gather,#daynight,#turn button,#characters button,.popup button,#shop";

/** 開いた状態でも画面からはみ出してはいけない、押さない部品と枠。一覧は依頼の枠に重なってよい。 */
const FRAMES = "#mission,#side,#speed,#who-list,#menu";

export default async function ({ adv, check, cmd, draw, ev, middleOf, ok, phone, reload, shot, together, wait }) {
  if (!phone) {
    await ok("PCで始まる画面では、顔の絵を描かない", "!document.querySelector('#who img')");
    await ev("dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch'}))");
    return ok("途中でタッチに替えると、丸いボタンにキャラの名前が出る",
      "(()=>{const b=document.getElementById('who-button');return b.getClientRects().length>0&&b.textContent==='ちいかわ'&&!b.querySelector('img')})()");
  }
  const resize = async ([width, height]) => {
    await cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
    await wait(200);
  };
  const FACES = 4;
  /** 顔の絵は、遊び始めてから1コマに1人ずつ足される。 */
  const passFaces = async () => {
    for (let i = 0; i <= FACES; i++) await draw();
  };
  const faces = async () => {
    await passFaces();
    return ev("[...document.querySelectorAll('#who-list img')].map(i=>i.src).join()");
  };
  const label = () => ev("document.getElementById('who-button').getAttribute('aria-label')");
  const touch = async (type, points) => {
    await cmd("Input.dispatchTouchEvent", { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
    await wait(80);
  };
  const press = async (selector, index) => {
    await touch("touchStart", [[7, ...(await middleOf(selector, index))]]);
    await touch("touchEnd", []);
  };
  const shown = (selector) =>
    ev(`[...document.querySelectorAll(${JSON.stringify(selector)})].some(e=>e.getClientRects().length>0)`);
  const text = (selector, index = 0) => ev(`document.querySelectorAll(${JSON.stringify(selector)})[${index}].textContent`);

  /** はみ出しと、押す部品の小ささ、押す部品どうしの重なり。 */
  const fits = async (name) => {
    const bad = await ev(`(()=>{const boxes=[...document.querySelectorAll(${JSON.stringify(PRESSED)})]
      .filter(e=>e.getClientRects().length).map(e=>[e.id||e.textContent,e.getBoundingClientRect(),e]);const bad=[];
      for(const [i,[a,r,e]] of boxes.entries()){if(r.left<0||r.top<0||r.right>innerWidth+.5||r.bottom>innerHeight+.5)bad.push(a+" はみ出し");
        if(r.width<40||r.height<40)bad.push(a+" が40px未満");
        const under=(x,y,r,q)=>x.id==='mission-line'&&y.closest('.popup')&&!!document.elementFromPoint(
          (Math.max(r.left,q.left)+Math.min(r.right,q.right))/2,(Math.max(r.top,q.top)+Math.min(r.bottom,q.bottom))/2)?.closest('.popup');
        for(const [b,q,f] of boxes.slice(i+1))if(!e.contains(f)&&!f.contains(e)&&r.left<q.right-.5&&q.left<r.right-.5&&r.top<q.bottom-.5&&q.top<r.bottom-.5&&!under(e,f,r,q)&&!under(f,e,q,r))bad.push(a+" と "+b)}
      for(const e of document.querySelectorAll(${JSON.stringify(FRAMES)})){const r=e.getBoundingClientRect();
        if(r.width&&(r.left<0||r.top<0||r.right>innerWidth+.5||r.bottom>innerHeight+.5))bad.push(e.id+" の枠がはみ出し")}
      return bad.join("、")})()`);
    check(`${name}：押す部品が40px以上で、重ならず画面に収まる`, !bad, bad);
  };

  await ev("game.traffic.cars.length=0;game.villagers.list.forEach(v=>Object.assign(v,{greeting:1e9,friend:{x:v.x,z:v.z+1}}))");
  // 操作説明は時間がたつと消える。消える前は地図や案内と別に数える
  await adv(13);

  await ok("ふだんは、丸いボタンと「☰」だけが出る",
    `['#who-button','#menu-button'].every(s=>document.querySelector(s).getClientRects().length)&&
     ['#characters','#gather','#daynight','#turn-left','#turn-right','#who-list','#menu'].every(s=>!document.querySelector(s).getClientRects().length)`);
  const bareFaces = await faces();
  await ok("開閉のボタンは、開くまとまりと結び付き、まとまりには名前がある",
    "['who-button','menu-button'].every(id=>{const p=document.getElementById(document.getElementById(id).getAttribute('aria-controls'));return p.getAttribute('role')==='group'&&p.getAttribute('aria-label')})");
  await ok("丸いボタンは46pxで、顔の絵がある",
    "(()=>{const b=document.getElementById('who-button').getBoundingClientRect(),i=document.querySelector('#who-button img');return b.width===46&&b.height===46&&i.naturalWidth>0})()");
  await fits("閉じているとき");
  await shot("1closed");

  await press("#who-button");
  await ok("丸いボタンを押すと、4体の一覧が開く",
    "[...document.querySelectorAll('#who-list button')].filter(b=>b.getClientRects().length).map(b=>b.textContent).join()==='ちいかわ,ハチワレ,うさぎ,モモンガ'");
  await fits("一覧を開いたとき");
  await shot("2who");
  await resize([phone[1], phone[0]]);
  await fits("開いたまま縦横を入れ替えたとき");
  check("縦横を入れ替えても、一覧は開いたまま", await shown("#who-list"));
  await resize(phone);
  await press("#who-list button", 1);
  await adv(0.1);
  await ok("一覧から選ぶと交代する", "game.active===1");
  check("選ぶと一覧が閉じる", !(await shown("#who-list")));
  await ok("丸いボタンは、交代した先のキャラを示す",
    "document.getElementById('who-button').getAttribute('aria-label').startsWith('ハチワレ')");

  for (const [name, button, list] of [["一覧", "#who-button", "#who-list"], ["メニュー", "#menu-button", "#menu"]]) {
    await press(button);
    check(`${name}は、押すと開く`, await shown(list));
    await press(button);
    check(`${name}は、もう一度押すと閉じる`, !(await shown(list)));
    await press(button);
    // 場所を決め打ちすると、項目が増えて一覧が伸びたときに、内側へ触れてしまう
    const outside = await ev(`(()=>{for(let y=.5;y<1;y+=.1)for(let x=.7;x>.3;x-=.1){const p=[innerWidth*x,innerHeight*y];
      if(document.elementFromPoint(...p)?.matches("body>canvas"))return p}})()`);
    await touch("touchStart", [[7, ...outside]]);
    await touch("touchEnd", []);
    check(`${name}は、外側に触れると閉じる`, !(await shown(list)));
  }

  await ok("自由行動中は、丸いボタンに印が無い",
    "!game.together&&getComputedStyle(document.getElementById('who-button'),'::after').content==='none'");
  await press("#menu-button");
  check("メニューに、呼ぶと昼夜の切り替えが出る",
    (await text("#menu button", 0)) === "みんなを呼ぶ" && (await text("#menu button", 1)) === "よるにする",
    `${await text("#menu button", 0)} / ${await text("#menu button", 1)}`);
  await fits("メニューを開いたとき");
  // 「依頼をやめる」は依頼の途中だけ出る
  await ok("メニューに出ている全部の項目に、指が届く",
    "[...document.querySelectorAll('#menu button')].filter(b=>b.getClientRects().length).every(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})");
  await shot("3menu");
  await press("#menu button", 0);
  await ok("メニューから、みんなを呼べる", "game.together");
  check("選ぶとメニューが閉じる", !(await shown("#menu")));
  await ok("集合中は、丸いボタンに印が付く",
    "getComputedStyle(document.getElementById('who-button'),'::after').content!=='none'");
  check("集合中は、読み上げでも分かる", (await label()).includes("集合中"), await label());
  await shot("4together");
  await press("#menu-button");
  check("集合中は、解散の項目になる", (await text("#menu button", 0)) === "解散する");
  await press("#menu button", 0);
  await ok("メニューから解散でき、印が消える",
    "!game.together&&getComputedStyle(document.getElementById('who-button'),'::after').content==='none'");
  check("解散すると、読み上げの集合中も消える", !(await label()).includes("集合中"), await label());

  await press("#menu-button");
  await press("#menu button", 1);
  await adv(2);
  await ok("メニューから夜にできる", "game.night===1");
  await press("#menu-button");
  check("夜は、昼にする項目になる", (await text("#menu button", 1)) === "ひるにする");
  await press("#menu button", 1);
  await adv(2);
  await ok("メニューから昼に戻せる", "game.night===0");

  await press("#menu-button");
  await ev("window.p0=game.characters[game.active].position.clone()");
  const [sx, sy] = await middleOf("#stick");
  await touch("touchStart", [[1, sx, sy]]);
  await touch("touchMove", [[1, sx, sy - 60]]);
  await adv(0.6);
  await ok("メニューを開いたまま歩ける", "game.characters[game.active].position.distanceTo(p0)>.5");
  check("歩いてもメニューは開いたまま", await shown("#menu"));
  await touch("touchEnd", []);

  await ev(`game.characters[game.active].position.set(${door.x},0,${door.z})`);
  await adv(0.4);
  await press("#prompt");
  await adv(1);
  const road = roadside("E", "F", 0.12);
  await ev(`(()=>{Object.assign(game.cars[0].state,{x:${road.x},z:${road.z},heading:${road.heading},speed:0,steer:0});game.view.yaw=${road.heading}+Math.PI})()`);
  await adv(0.5);
  await press("#menu-button");
  await fits("運転中にメニューを開いたとき");
  await touch("touchStart", [[1, ...(await middleOf("#gas"))]]);
  await adv(1);
  await ok("メニューを開いたまま運転できる", "game.driving===0&&game.cars[0].state.speed>3");
  check("運転してもメニューは開いたまま", await shown("#menu"));
  await shot("5drive");
  await touch("touchEnd", []);
  await press("#menu-button");
  await press("#who-button");
  await fits("運転中に一覧を開いたとき");
  await press("#who-button");
  await press("#prompt");
  await adv(5);
  await ok("降りられる", "game.driving===-1");

  const together4 = "game.characters.every(c=>c.object.parent===game.characters[game.active].object.parent)";
  const buttonLeft = () => ev("document.getElementById('menu-button').getBoundingClientRect().left");
  const outsideLeft = await buttonLeft();
  // 混んだ機械では歩く距離がぶれ、依頼の開始地点に入ることがある。依頼の途中は、おうちに入れない
  await ev("game.board.active&&game.board.cancel()");
  await ev(`game.view.distance=7;game.characters[game.active].position.set(${home.x},0,${home.z + home.r + 0.6})`);
  await adv(0.5);
  await press("#prompt");
  await adv(1);
  await ok("おうちに入れる", "game.indoors");
  check("部屋では地図の枠を残さず、「☰」は町と同じ位置にある",
    !(await shown("#map")) && Math.abs((await buttonLeft()) - outsideLeft) < 1, [outsideLeft, await buttonLeft()]);
  await ok("部屋のカメラは、引いた距離のままでも壁の内側にいる",
    `Math.hypot(game.camera.position.x,game.camera.position.z)<${ROOM.radius}`);
  await fits("部屋の中");
  await shot("room-day");
  await press("#who-button");
  await fits("部屋の中で一覧を開いたとき");
  await press("#who-list button", 2);
  await adv(1);
  await ok("部屋の中で交代でき、交代した相手も部屋にいる",
    "game.active===2&&game.indoors&&game.characters[2].object.parent!==game.cars[0].object.parent");
  await press("#menu-button");
  await press("#menu button", 0);
  await adv(2);
  await ok("部屋の中で「☰」からみんなを呼ぶと、4体がそろう", `game.together&&${together4}`);
  await press("#menu-button");
  await press("#menu button", 1);
  await adv(2);
  await ok("部屋の中で夜にできる", "game.night===1");
  await press("#menu-button");
  check("部屋の中でも、項目は次に押すとどうなるかを示す", (await text("#menu button", 1)) === "ひるにする",
    await text("#menu button", 1));
  await fits("部屋の中でメニューを開いたとき");
  await press("#menu-button");
  await shot("room-night");
  // 交代した相手は扉から離れて立つことがある。歩く確認は room.mjs にあるので、扉の前へ置く
  await ev(`game.characters[game.active].position.set(${ROOM_DOOR.x},0,${ROOM_DOOR.z})`);
  await adv(0.5);
  await press("#prompt");
  await adv(2);
  await ok("「外に出る」で町へ戻り、地図がまた出る",
    "!game.indoors&&document.getElementById('map').getClientRects().length>0");
  await ok("部屋に入る前に指で変えた距離が、出たあとも残る", "game.view.distance===7");
  await press("#menu-button");
  await press("#menu button", 1);
  await adv(2);
  await press("#menu-button");
  await press("#menu button", 0);
  await ev("game.view.distance=5.8");

  await together();
  await ev(`game.board.money=700;game.characters[game.active].position.set(${SHOP.x},0,${SHOP.z})`);
  await adv(1);
  await press("#prompt");
  await adv(1.5);
  await ok("お店では、4体のボタンが出て、丸いボタンと「☰」は消える",
    "document.querySelector('#characters button').getClientRects().length>0&&!document.getElementById('who-button').getClientRects().length&&!document.getElementById('menu-button').getClientRects().length");
  await fits("お店");
  await press("#characters button", 2);
  await adv(1.5);
  await ok("お店でお客さんを選べる", "game.active===2&&document.getElementById('shop-character').textContent==='うさぎ'");
  await shot("6shop");
  await press('#shop-items button[aria-label^="赤いリボン"]');
  await wait(300);
  await ok("選んだお客さんが買い物できる", "game.characters[2].hatId==='ribbon'&&game.board.money===550");

  await reload();
  await ok("帽子は開き直しても残っている", "game.characters[2].hatId==='ribbon'");
  check("かぶっている帽子は、顔の絵に描かない", bareFaces.split("data:").length > FACES && (await faces()) === bareFaces);

  // 描画の結果を読み出せない端末の代わりに、読み出しを失敗させる
  for (const [how, method, body] of [["例外になる", "getImageData", "throw new Error('読み出せない')"], ["何も書き込まれない", "drawImage", ""]]) {
    const { identifier } = await cmd("Page.addScriptToEvaluateOnNewDocument",
      { source: `CanvasRenderingContext2D.prototype.${method}=function(){${body}}` });
    await reload();
    await passFaces();
    await ok(`顔の読み出しが${how}ときも、起動して、4体が町にいる`, "game.characters.every(c=>c.object.parent===game.cars[0].object.parent)");
    await press("#who-button");
    await ok(`顔の読み出しが${how}ときは、一覧に名前だけを書く`,
      "!document.querySelector('#who img')&&[...document.querySelectorAll('#who-list button')].map(b=>b.textContent).join()==='ちいかわ,ハチワレ,うさぎ,モモンガ'");
    await press("#who-list button", 3);
    await ok(`顔の読み出しが${how}ときは、丸いボタンに名前が収まる`,
      "(()=>{const b=document.getElementById('who-button');return b.textContent==='モモンガ'&&b.getBoundingClientRect().width===46&&b.scrollWidth<=b.clientWidth})()");
    await shot("7noface");
    await cmd("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  }
}
