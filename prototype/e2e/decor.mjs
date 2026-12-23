// 家具をお店で買い、おうちの部屋に飾る。買う所から、実際のキーと指で行う。
import { meadow } from "../src/areas/meadow/area.js";
import { FURNITURE as ALL } from "../src/decor.ts";

const { shop: SHOP } = meadow;
const home = meadow.landmarks.find(({ kind }) => kind === "home");
const DOOR = { x: home.x, z: home.z + home.r + 0.6 };
const FURNITURE = ALL.filter(({ price, only }) => price && !only);
const PRICE = FURNITURE.reduce((sum, { price }) => sum + price, 0);
const LEFT_MONEY = 40;

/** 場所の並び順は、置いた順でも表の順でもよい。 */
const sorted = (json) => {
  const { spots, theme } = JSON.parse(json);
  return JSON.stringify([Object.entries(spots).sort(), theme]);
};

/** 部品 id が画面からはみ出すか、表示中のほかの部品に重なるか。 */
const crowding = (target) => `(()=>{const d=document.getElementById('${target}').getBoundingClientRect();const bad=[];
  if(d.left<-.5||d.top<-.5||d.right>innerWidth+.5||d.bottom>innerHeight+.5)bad.push('はみ出し');
  for(const id of ['prompt','decorate','stick-zone','buttons','side','help','turn','guide','guide-all','who-button','menu-button','characters','mission','daynight','gather','sound'].filter(id=>id!=='${target}')){
    const e=document.getElementById(id);if(!e||!e.getClientRects().length||getComputedStyle(e).visibility==='hidden')continue;const r=e.getBoundingClientRect();
    if(r.left<d.right-.5&&d.left<r.right-.5&&r.top<d.bottom-.5&&d.top<r.bottom-.5)bad.push(id+' と重なる')}
  return bad.join('、')})()`;

export default async function ({ adv, check, cmd, draw, ev, middleOf, ok, phone, reload, shot, tap, wait }) {
  const touch = async (x, y) => {
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 7, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(80);
  };
  const asPhone = async () => {
    if (!phone) return;
    // 前の操作でキーを送ると画面がキーボード向けの配置になるので、先に触れてスマホの配置へ戻す
    await ev("dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch'}))");
    await adv(0.1);
  };
  const use = async () => {
    if (!phone) return tap("KeyE", "e");
    await asPhone();
    return touch(...await middleOf("#prompt"));
  };
// もようがえの項目は太字が名前。「左」と「左の奥」を取り違えないよう、全体で比べる
  const buttonOf = (panel, name) => `[...document.querySelectorAll('${panel} button')].find(b=>{const t=b.querySelector('b');
    return t?t.textContent==='${name}':(b.getAttribute('aria-label')??b.textContent).startsWith('${name}')})`;
  /** 見えて指が届く所にあるボタンだけを押す。送れば届くときは、送ってから押す。 */
  const push = async (panel, name) => {
    const at = await ev(`(()=>{const b=${buttonOf(panel, name)};if(!b||b.disabled)return null;b.scrollIntoView({block:'nearest'});
      const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      return b.contains(document.elementFromPoint(x,y))&&r.height>=40-(${!phone}?16:0)?[x,y]:null})()`);
    if (!at) return false;
    if (phone) await touch(...at);
    else {
      for (const type of ["mousePressed", "mouseReleased"]) {
        await cmd("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
      }
      await wait(50);
    }
    return true;
  };
  const stand = async ({ x, z }) => {
    await ev(`game.characters[game.active].position.set(${x},0,${z})`);
    await adv(0.5);
  };
  const open = async () => {
    if (!phone) await tap("KeyG", "g");
    else {
      await asPhone();
      await touch(...await middleOf("#decorate"));
    }
    await adv(0.1);
  };
  /** 場所を選び、物を選び、場所の一覧へ戻る。 */
  const put = async (place, item) => {
    const done = (await push("#decor", place)) && (await push("#decor-items", item));
    await push("#decor", "場所へもどる");
    await adv(0.1);
    return done;
  };
  const inRoom = "game.characters[game.active].object.parent";
  const piece = (id) => ev(`(()=>{const p=${inRoom}.getObjectByName('decor-${id}');return p.visible?[p.position.x,p.position.z]:null})()`);
  const floor = () => ev(`${inRoom}.getObjectByName('room-floor').material.color.getHexString()`);
  const placed = () => ev("JSON.stringify(game.shop.room.spots)");
  const enter = async () => {
    await stand(DOOR);
    await use();
    await adv(1);
  };

  await ev("game.traffic.cars.length=0;game.villagers.list.forEach(v=>Object.assign(v,{greeting:1e9,friend:{x:v.x,z:v.z+1}}))");
  await enter();
  await ok("部屋の中では、もようがえのボタンが出る", "game.indoors&&document.getElementById('decorate').getClientRects().length>0");
  await asPhone();
  check("もようがえのボタンは、画面に収まり、ほかの部品と重ならない", !(await ev(crowding("decorate"))), await ev(crowding("decorate")));
  await shot("0button");
  await open();
  await ok("何も持っていないときは、お店で買えると分かる", "document.getElementById('decor-guide').textContent.includes('お店で家具を買える')");
  await push("#decor", "閉じる");
  await adv(0.2);
  await use();
  await adv(1);
  await ok("町では、もようがえのボタンが出ない", "!game.indoors&&!document.getElementById('decorate').getClientRects().length");

  await ev(`game.board.money=${PRICE + LEFT_MONEY}`);
  await stand(SHOP);
  await use();
  await adv(1);
  await push("#shop-shelves", "家具");
  const failed = [];
  for (const { name } of FURNITURE) if (!(await push("#shop-items", name))) failed.push(name);
  check("お店の一覧を送ると、家具8点すべてに手が届いて買える", !failed.length, failed);
  await ok("代金の合計どおりにお金が減る", `game.board.money===${LEFT_MONEY}`);
  await ok("買った家具は「購入ずみ」になり、もう押せない",
    `(()=>{const b=${buttonOf("#shop-items", "本棚")};return b.disabled&&b.textContent==='購入ずみ'})()`);
  await shot("1shop");
  await push("#shop", "閉じる");
  await adv(0.2);

  await enter();
  await open();
  await ok("もようがえの画面に、8か所と壁と床の色が並ぶ", "document.querySelectorAll('#decor-items button').length===9");
  check("もようがえの画面は、画面に収まり、ほかの部品と重ならない", !(await ev(crowding("decor"))), await ev(crowding("decor")));
  await shot("2places");
  check("本棚を左の奥に置ける", await put("左の奥", "本棚"));
  check("花びんを右の奥に置ける", await put("右の奥", "花びん"));
  check("ぬいぐるみを左に置ける", await put("左", "大きなぬいぐるみ"));
  check("灯りを右に置ける", await put("右", "灯り"));
  check("絵を右の壁に飾れる", await put("右の壁", "かべの絵"));
  check("敷物を真ん中に敷ける", await put("真ん中", "丸い敷物"));
  const [x, z] = (await piece("bookshelf")) ?? [];
  check("置いた本棚が、部屋の左の奥に出る", x < -2 && z < -2, [x, z]);
  check("並べて持っている物が、それぞれの場所に出る",
    (await placed()) === JSON.stringify({ "back-left": "bookshelf", "back-right": "vase", left: "plush", right: "lamp", "wall-right": "painting", center: "rug" }),
    await placed());

  await push("#decor", "左の奥");
  await adv(1.5);
  // 一覧に隠れない所へ景色をずらすのは、描くとき
  await draw();
  await ok("選んだ場所が、画面に映る", `(()=>{const p=${inRoom}.getObjectByName('decor-bookshelf').position.clone();p.y=.7;
    game.camera.updateMatrixWorld();p.project(game.camera);
    const x=(p.x+1)/2*innerWidth,y=(1-p.y)/2*innerHeight;return p.z<1&&document.elementFromPoint(x,y)?.matches('body>canvas')})()`);
  await ok("ほかの場所にある物には、今の場所が書いてある", `${buttonOf("#decor-items", "花びん")}.textContent.includes('いまは右の奥')`);
  check("選べる物の画面も、画面に収まり、ほかの部品と重ならない", !(await ev(crowding("decor"))), await ev(crowding("decor")));
  await shot("3choices");
  await push("#decor-items", "花びん");
  await adv(0.1);
  check("別の物を選ぶと入れ替わり、元の場所からは外れる", (await piece("bookshelf")) === null && (await piece("vase"))?.[0] < -2
    && !(await placed()).includes("back-right"), await placed());
  await push("#decor-items", "なし");
  await adv(0.1);
  check("「なし」を選ぶと外れる", (await piece("vase")) === null);
  await push("#decor-items", "本棚");
  await push("#decor", "場所へもどる");

  const plain = await floor();
  check("部屋の色を、お祭りふうに替えられる", await put("壁と床の色", "お祭りふうの部屋"));
  const festive = await floor();
  await put("壁と床の色", "洞穴ふうの部屋");
  const cave = await floor();
  await put("壁と床の色", "元の色");
  check("2種類の部屋の色は互いに違い、元の色にも戻せる",
    new Set([plain, festive, cave]).size === 3 && (await floor()) === plain, [plain, festive, cave]);
  await put("壁と床の色", "お祭りふうの部屋");

  const still = await ev("JSON.stringify(game.characters.map(c=>c.position.toArray()))");
  for (const [code, key] of [["KeyW", "w"], ["Space", " "]]) {
    await cmd("Input.dispatchKeyEvent", { type: "keyDown", code, key });
    await adv(0.3);
    await cmd("Input.dispatchKeyEvent", { type: "keyUp", code, key });
  }
  const muted = await ev("localStorage.getItem('chiikawa-town-sound')");
  for (const [code, key] of [["KeyN", "n"], ["KeyM", "m"], ["KeyF", "f"], ["Digit2", "2"]]) await tap(code, key);
  await adv(1);
  check("もようがえの間は、歩く、跳ぶ、昼夜、音、集合、交代のキーが効かない",
    (await ev("localStorage.getItem('chiikawa-town-sound')")) === muted &&
    (await ev("JSON.stringify(game.characters.map(c=>c.position.toArray()))")) === still
    && (await ev("game.night===0&&!game.together&&game.active===0&&!document.getElementById('decor').hidden")));
  await ok("もようがえの間は、外に出る案内を出さない", "document.getElementById('prompt').hidden");
  for (const [code, key] of [["KeyE", "e"], ["Escape", "Escape"], ["KeyG", "g"]]) {
    if (await ev("document.getElementById('decor').hidden")) await tap("KeyG", "g");
    await tap(code, key);
    await adv(0.1);
    await ok(`${key}で閉じ、部屋に残る`, "document.getElementById('decor').hidden&&game.indoors");
  }
  for (let i = 0; i < 4; i++) {
    await ev(`game.view.yaw=${(i * Math.PI) / 2};game.view.pitch=.32`);
    await adv(0.3);
    await shot(`4room-${i}`);
  }

  const before = await ev("JSON.stringify(game.shop.room)");
  await ev("game.view.yaw=0");
  await stand({ x: 0, z: 2.6 });
  await use();
  await adv(1);
  await ok("飾った部屋から、扉を通って外へ出られる", "!game.indoors");
  await reload();
  await adv(0.2);
  check("開き直しても、置いた家具、部屋の色、お金が残る",
    sorted(await ev("JSON.stringify(game.shop.room)")) === sorted(before) && (await ev(`game.board.money===${LEFT_MONEY}`)), await ev("JSON.stringify(game.shop.room)"));
  await enter();
  check("開き直したあとの部屋にも、家具と色が出ている", (await piece("bookshelf"))?.[0] < -2 && (await floor()) === festive);
}
