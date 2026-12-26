// 昼と夜の移り変わり。切り替え、ボタンの置き場所、夜の画面の見分けやすさ。
import { ROAD_WIDTH } from "../src/layout.ts";
import sharp from "sharp";
import { DAWN_TIME, DUSK_TIME, NIGHT_TIME } from "../src/daytime.ts";
import { meadow } from "../src/areas/meadow/area.ts";
import { spilled } from "./fits.mjs";
import { door } from "./spots.mjs";

const { roadside } = meadow;

export default async function ({ adv, brief, check, cmd, ev, middleOf, ok, phone, shot, tap, together, wait }) {
  const night = () => ev("game.night");
  const toast = () => ev("document.getElementById('toast').textContent");
  // タッチ画面では切り替えが「☰」の中にある
  const toggle = phone ? "menu-button" : "daynight";
  /** 画面からはみ出した部品と、切り替えに使うボタンに重なる部品。 */
  const collisions = (ids) => ev(`(()=>{const boxes=${JSON.stringify(ids)}.map(i=>[i,document.getElementById(i).getBoundingClientRect()]);
    const bad=[];for(const [a,r] of boxes){if(!r.width||r.left<0||r.top<0||r.right>innerWidth+.5||r.bottom>innerHeight+.5)bad.push(a+" はみ出し");
    for(const [b,q] of boxes)if(a!==b&&a==="${toggle}"&&r.left<q.right&&q.left<r.right&&r.top<q.bottom&&q.top<r.bottom)bad.push(a+" と "+b)}return bad.join("、")})()`);
  const touch = async (selector, index) => {
    const [x, y] = await middleOf(selector, index);
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 1, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(80);
  };
  const press = async () => {
    if (phone) {
      await touch("#menu-button");
      await touch("#menu button", 1);
    } else {
      const [x, y] = await middleOf("#daynight");
      for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
      await wait(80);
    }
  };

  /** 時間とともに昼と夜が替わり、夜の画面で、道、キャラ、目的地を見分けられる。 */
  async function change() {
    await tap("KeyN", "n");
    await adv(1.7);
    check("Nキーで昼に戻る", (await night()) === 0, await night());
    check("朝になったことを知らせる", (await toast()) === "朝になったよ", await toast());

    // 夜の深さが半分を超える直前に、ほかの案内を出す
    await ev(`game.clock.set(${(DUSK_TIME + NIGHT_TIME) / 2 - 0.2})`);
    await tap("KeyF", "f");
    const busy = await toast();
    await adv(0.5);
    check("自動で夜になる知らせは、出ている案内を上書きしない", (await toast()) === busy, await toast());
    await adv(3);
    check("ほかの案内が消えてから、夜になったことを知らせる", (await toast()) === "夜になったよ", await toast());
    await tap("KeyF", "f");
    await ev("game.clock.set(0)");
    await adv(3.5);

    await ev(`game.clock.set(${DUSK_TIME - 1})`);
    await adv(60);
    check("放っておくと夜になる", (await night()) === 1, await night());
    await ev(`game.clock.set(${DAWN_TIME - 1})`);
    await adv(60);
    check("放っておくと朝になる", (await night()) < 0.01, await night());

    await ev("game.views[0].detail.userData.night=(amount)=>{window.seenNight=amount}");
    await tap("KeyN", "n");
    await adv(2);
    await ok("エリアが用意した夜の飾りに、夜の深さが渡る", "window.seenNight===1&&game.night===1");

    // 見分けやすさは、部品を隠した夜の画面の色を測る
    await together();
    await ev("game.views.forEach(v=>v.movers.scale.setScalar(0));game.characters.slice(1).forEach(c=>c.object.scale.setScalar(0))");
    const ui = (visibility) => ev(`document.querySelectorAll('body>*:not(canvas)').forEach(e=>e.style.visibility='${visibility}')`);
    const capture = async () => {
      await ev("__resume()");
      await wait(450);
      await ev("window.__render=false");
      const { data } = await cmd("Page.captureScreenshot");
      const { data: pixels, info } = await sharp(Buffer.from(data, "base64")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      return ([px, py], half = 4) => {
        const sum = [0, 0, 0];
        let count = 0;
        for (let y = Math.round(py) - half; y <= py + half; y++) {
          for (let x = Math.round(px) - half; x <= px + half; x++, count++) {
            sum.forEach((_, i) => (sum[i] += pixels[(y * info.width + x) * info.channels + i]));
          }
        }
        return sum.map((v) => v / count);
      };
    };
    const apart = (a, b) => Math.round(Math.hypot(...a.map((v, i) => v - b[i])));
    const onScreen = (x, y, z) => ev(`(()=>{const p=game.camera.position.clone().set(${x},${y},${z}).project(game.camera);
      return [(p.x+1)/2*innerWidth,(1-p.y)/2*innerHeight]})()`);

    // 道のまん中と、そのすぐ脇の草
    const at = roadside("E", "F", 0.62);
    const ahead = roadside("E", "F", 0.82);
    await ev(`game.characters[0].position.set(${at.x},0,${at.z});Object.assign(game.view,{yaw:${Math.atan2(at.x - ahead.x, at.z - ahead.z)},pitch:.75,distance:7,target:null})`);
    await adv(0.3);
    await ui("hidden");
    let read = await capture();
    const roadColor = read(await onScreen((at.x + ahead.x) / 2, 0.02, (at.z + ahead.z) / 2));
    // 縦長の画面では、足元の草が画面の外に出る。外を測ると、無関係な色を読んでしまう
    const [width, height] = await ev("[innerWidth, innerHeight]");
    let grassAt;
    for (const along of [0.62, 0.8, 0.9]) for (const side of [1, -1]) {
      const { x, z } = roadside("E", "F", along, side * (ROAD_WIDTH / 2 + 0.6));
      const [px, py] = await onScreen(x, 0, z);
      if (px > 10 && px < width - 10 && py > 10 && py < height - 10) grassAt ??= [px, py];
    }
    check("道のわきの草が、画面に映っている", grassAt);
    const grassColor = read(grassAt);
    check(`夜でも道と草を見分けられる（色の差${apart(roadColor, grassColor)}）`, apart(roadColor, grassColor) >= 18, `${roadColor} / ${grassColor}`);
    const brightness = (c) => c.reduce((a, b) => a + b) / 3;
    check(`夜の地面は真っ暗にならない（明るさ${Math.round(brightness(grassColor))}）`, brightness(grassColor) >= 50, grassColor);

    const body = await onScreen(at.x, 0.55, at.z);
    const shown = read(body);
    await ev("game.characters[0].object.scale.setScalar(0)");
    read = await capture();
    const behind = read(body);
    check(`夜でもキャラを背景から見分けられる（色の差${apart(shown, behind)}）`, apart(shown, behind) >= 45, `${shown} / ${behind}`);
    await ev("game.characters[0].object.scale.setScalar(1)");

    const { x, z } = meadow.missions[0].start;
    await ev(`game.characters[0].position.set(${x},0,${z + 5});Object.assign(game.view,{yaw:0,pitch:.4,distance:6,target:null})`);
    await adv(0.3);
    read = await capture();
    const beam = read(await onScreen(x, 1.4, z));
    const beside = read(await onScreen(x + 1.8, 1.4, z));
    check(`夜でも目的地の光を見分けられる（色の差${apart(beam, beside)}）`, apart(beam, beside) >= 45, `${beam} / ${beside}`);
    await ui("");
    await shot("2night-goal");
  }

  await ok("昼から始まる", "game.night===0");
  const buttons = phone ? ["menu-button", "who-button"] : ["daynight", "characters", "turn-left", "turn-right"];
  const boxes = [...buttons, "mission", "side", ...(phone ? ["stick", "jump"] : ["help"])];
  const over = await collisions(boxes);
  check("切り替えボタンが、ほかの部品と重ならず画面に収まる", !over, over);
  const wide = await ev(spilled("#mission"));
  check("文字が枠からはみ出さない", !wide, wide);
  await shot("1day");

  await press();
  await adv(0.3);
  const early = await night();
  check("ボタンを押すと、急に変わらず夜へ向かう", early > 0 && early < 0.5, early);
  await adv(1.4);
  check("ボタンを押すと、2秒以内に夜になる", (await night()) === 1, await night());
  check("夜になったことを知らせる", (await toast()) === "夜になったよ", await toast());
  if (phone) {
    await touch("#menu-button");
    const cut = await ev(spilled("#menu"));
    check("「☰」の項目の文字が枠からはみ出さない", !cut, cut);
    await ok("「☰」の項目は、次に押すと昼になることを示す",
      "(()=>{const b=document.querySelectorAll('#menu button')[1];return b.getClientRects().length>0&&b.textContent==='ひるにする'})()");
    await touch("#menu-button");
  } else await ok("ボタンは、次に押すと昼になることを示す", "document.getElementById('daynight').textContent==='ひる'");
  // 時計と夜の色は、画面の大きさを使わない
  if (!brief) await change();

  await ev(`game.characters[0].position.set(${door.x},0,${door.z});game.view.target=null`);
  await ev("game.traffic.cars.length=0");
  await adv(0.3);
  await tap("KeyE", "e");
  await adv(1.5);
  if (phone) {
    await ev("document.body.classList.add('touch')");
  }
  const driving = await collisions([...buttons, "mission", "side", "speed", "prompt",
    ...(phone ? ["stick", "gas", "pedal"] : [])]);
  check("運転中も、切り替えボタンがほかの部品と重ならない", !driving, driving);
  await shot("3night-drive");
}
