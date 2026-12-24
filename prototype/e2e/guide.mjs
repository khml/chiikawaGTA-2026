// スマートフォンの操作の案内。出る場面、操作と時間で消えること、「☰」からの見直し、部品との重なり。
import { door } from "./spots.mjs";

/** 案内が重なってはいけない部品。開いた一覧と数秒の知らせは別に扱う。 */
const PARTS = "#who-button,#menu-button,#map,#money,#mission-line>span,#stick,#jump,#gas,#pedal,#prompt,#speed,#snack";

/** 案内と、部品や、操作中のキャラと車が映る範囲との重なり。 */
const overlaps = (id) => `(()=>{game.camera.updateMatrixWorld();const card=document.getElementById('${id}').getBoundingClientRect();
  const hit=(l,t,r,b)=>card.left<r&&l<card.right&&card.top<b&&t<card.bottom;
  const bad=[...document.querySelectorAll('${PARTS}')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&getComputedStyle(e).visibility!=='hidden'&&hit(r.left,r.top,r.right,r.bottom)}).map(e=>e.id||'mission');
  const car=game.cars[game.driving],hero=game.characters[game.active].object,spots=[];
  for(const x of car?[-.8,.8]:[-.4,.4])for(const z of car?[-1.2,1.2]:[-.4,.4])for(const y of car?[0,1.5]:[0,1.2]){
    const at=car?car.local(x,z):{x:hero.position.x+x,z:hero.position.z+z};
    const p=hero.position.clone().set(at.x,y,at.z).project(game.camera);spots.push([(p.x+1)/2*innerWidth,(1-p.y)/2*innerHeight])}
  const xs=spots.map(p=>p[0]),ys=spots.map(p=>p[1]);
  if(hit(Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)))bad.push(car?'車':'キャラ');
  if(card.left<0||card.top<0||card.right>innerWidth+.5||card.bottom>innerHeight+.5)bad.push('はみ出し');
  return bad.join('、')})()`;

export default async function ({ adv, check, cmd, ev, middleOf, ok, reload, shot, wait }) {
  const FOOT = "左のスティックで歩く。大きく倒すと走る/画面をなぞると視点が回る/2本指で近づける";
  const CAR = "スティックを倒した方へ進む/下でブレーキとバック";
  const touch = async (type, points) => {
    await cmd("Input.dispatchTouchEvent", { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
    await wait(80);
  };
  const press = async (selector, index) => {
    await touch("touchStart", [[7, ...(await middleOf(selector, index))]]);
    await touch("touchEnd", []);
  };
  const lines = () => ev("[...document.querySelectorAll('#guide span')].filter(()=>document.getElementById('guide').getClientRects().length).map(e=>e.textContent).join('/')");
  const clear = async (id, name) => {
    check(`${name}：表示されている`, await ev(`document.getElementById('${id}').getClientRects().length>0`));
    const bad = await ev(overlaps(id));
    check(`${name}：部品、キャラ、車に重ならない`, !bad, bad);
  };
  const quiet = () => ev("game.traffic.cars.length=0;game.villagers.list.forEach(v=>Object.assign(v,{greeting:1e9,friend:{x:v.x,z:v.z+1}}))");
  const board = async () => {
    await ev(`game.characters[game.active].position.set(${door.x},0,${door.z})`);
    await adv(0.3);
    await press("#prompt");
    await adv(2);
  };

  /** スティックを (dx, dy) へ倒したまま、少し時間を進める。 */
  const push = async (dx, dy) => {
    const [x, y] = await middleOf("#stick");
    await touch("touchStart", [[1, x, y]]);
    await touch("touchMove", [[1, x + dx, y + dy]]);
    await adv(0.3);
    await touch("touchEnd", []);
  };
  const [w, h] = await ev("[innerWidth,innerHeight]");

  await quiet();
  await adv(0.5);
  check("始めると、歩き方と視点の案内が出る", (await lines()) === FOOT, await lines());
  await clear("guide", "始めの案内");
  await shot("1start");

  await press("#mission-line");
  await adv(0.1);
  check("依頼の文を開いている間は、案内を隠す",
    (await ev("document.getElementById('mission-detail').getClientRects().length>0")) && (await lines()) === "", await lines());
  await adv(12);
  await press("#mission-line");
  await adv(0.1);
  check("隠していた間は、10秒に数えない", (await lines()) === FOOT, await lines());

  const distance = await ev("game.view.distance");
  const covers = [
    ["「☰」", () => press("#menu-button"), () => press("#menu-button")],
    ["キャラの一覧", () => press("#who-button"), () => press("#who-button")],
    // 指を動かさずに触れて閉じる。なぞると、視点を回したことになる
    ["「操作の説明」", async () => { await press("#menu-button"); await press("#menu button", 2); },
      async () => { await touch("touchStart", [[1, w * 0.6, h * 0.45]]); await touch("touchEnd", []); }],
  ];
  for (const [name, open, close] of covers) {
    await open();
    await adv(0.1);
    check(`${name}を開いている間は、案内を隠す`, (await lines()) === "", await lines());
    await adv(12);
    await close();
    await adv(0.1);
    check(`${name}を閉じると、案内の続きが出る`, (await lines()) === FOOT, await lines());
  }

  await push(0, -40);
  check("歩くと、歩き方の案内が消える", !(await lines()).includes("歩く") && (await lines()).includes("なぞる"), await lines());
  await touch("touchStart", [[1, w * 0.6, h * 0.45]]);
  await touch("touchMove", [[1, w * 0.6 + 60, h * 0.45]]);
  await touch("touchEnd", []);
  await adv(0.2);
  check("画面をなぞると、視点の案内が消える", (await lines()) === "2本指で近づける", await lines());
  await touch("touchStart", [[1, w * 0.5, h * 0.45], [2, w * 0.65, h * 0.45]]);
  await touch("touchMove", [[1, w * 0.4, h * 0.45], [2, w * 0.75, h * 0.45]]);
  await touch("touchEnd", []);
  await adv(0.2);
  check("2本指で広げると、近づける案内が消える", (await lines()) === "", await lines());
  // 重なりは、始めのカメラの距離で見る。近づけたままだと、車が画面いっぱいに映る
  await ev(`game.view.distance=${distance}`);

  await board();
  check("初めて車に乗ると、運転の案内が出る", (await lines()) === CAR, await lines());
  await ev("game.shop.snackLeft=60;game.board.active=true;game.board.enterStage(0);game.board.timeLeft=90");
  await adv(0.2);
  await clear("guide", "運転の案内（依頼中、食べ物の効き目あり）");
  await shot("2car");
  await push(0, -40);
  check("スティックで進むと、進み方の案内が消える", (await lines()) === "下でブレーキとバック", await lines());
  await push(0, 45);
  check("スティックを下へ倒すと、ブレーキとバックの案内が消える", (await lines()) === "", await lines());
  await press("#prompt");
  await adv(5);
  await board();
  check("乗り直しても、同じ案内は繰り返さない", (await ev("game.driving>=0")) && (await lines()) === "", await lines());

  await press("#menu-button");
  await press("#menu button", 2);
  const text = await ev("document.getElementById('guide-all').textContent");
  check("「☰」の「操作の説明」で、歩きと運転の両方を見直せる",
    (await ev("document.getElementById('guide-all').getClientRects().length>0")) && text.includes("左のスティックで歩く") && text.includes("下でブレーキとバック"), text);
  await clear("guide-all", "見直しの説明（運転中）");
  await shot("3all");
  await touch("touchStart", [[1, w * 0.6, h * 0.45]]);
  await touch("touchEnd", []);
  await ok("画面に触れると、見直しの説明が閉じる", "!document.getElementById('guide-all').getClientRects().length");

  await reload();
  await quiet();
  await adv(0.5);
  check("開き直すと、始めの案内がまた出る", (await lines()) === FOOT, await lines());
  await ev("game.shop.snackLeft=60;game.board.active=true;game.board.enterStage(0);game.board.timeLeft=90");
  await adv(0.2);
  await clear("guide", "始めの案内（依頼中、食べ物の効き目あり）");
  await press("#menu-button");
  await press("#menu button", 2);
  await clear("guide-all", "見直しの説明（歩き）");
  await touch("touchStart", [[1, w * 0.6, h * 0.45]]);
  await touch("touchEnd", []);

  await press("#menu-button");
  await press("#menu button", 1);
  // 知らせは、空が暗くなり始めてから出る
  await adv(1.5);
  check("知らせが出ている間は、案内を隠す", (await ev("!document.getElementById('toast').hidden")) && (await lines()) === "", await lines());
  await push(0, -40);
  await adv(3.5);
  check("知らせが出ている間に歩いても、歩き方の案内は消える", (await lines()) !== "" && !(await lines()).includes("歩く"), await lines());

  await board();
  check("10秒たつ前に車に乗ると、運転の案内が出る", (await lines()) === CAR, await lines());
  await press("#prompt");
  await adv(1);
  check("降りると、歩きの案内の続きが出る", (await lines()).includes("2本指で近づける"), await lines());
  await adv(10);
  check("10秒たつと消える", (await lines()) === "", await lines());
  await board();
  check("操作せずに乗り直すと、残りの運転の案内が出る", (await lines()) === CAR, await lines());
  await adv(10);
  check("運転の案内も、操作しなくても10秒で消える", (await ev("game.driving>=0")) && (await lines()) === "", await lines());
}
