// 広げた海辺を、行動ボタン（PCはキー、スマートフォンはタッチ）で遊ぶ。岬の先まで歩き、潮だまりの生き物を見つけ、
// 海の家で買って座り、とうだいから岬を眺める。見つけた記録が開き直しても残ることも確かめる。
import { ORDER, POOLS, TIP, TRAIL } from "../src/areas/beach/cape.ts";
import { createPilot } from "./pilot.mjs";

export default async function (tools) {
  const { adv, check, cmd, draw, ev, middleOf, ok, phone, reload, shot, tap, wait } = tools;
  const pilot = createPilot(tools);
  const press = async (selector) => {
    const [x, y] = await middleOf(selector);
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 7, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(60);
  };
  const act = async () => {
    // キーで歩いたあとも、指の画面の配置で押せるよう、先に画面に触れる
    if (phone) await press("#prompt");
    else await tap("KeyE", "e");
    await adv(0.3);
  };
  const prompt = () => ev("document.getElementById('prompt').textContent");
  const center = await ev("({x:game.area.center.x,z:game.area.center.z})");
  const world = ({ x, z }) => ({ x: x + center.x, z: z + center.z });
  const place = async (spot) => {
    const { x, z } = world(spot);
    await ev(`game.characters[game.active].position.set(${x},0,${z});game.view.target=null`);
    await adv(0.2);
  };
  const look = async (yaw, pitch, distance) => {
    await ev(`Object.assign(game.view,{yaw:${yaw},pitch:${pitch},distance:${distance},target:null,sinceDrag:0})`);
    await adv(0.3);
  };
  const both = async (name) => {
    for (const [time, clock] of [["day", 0], ["night", 300]]) {
      await ev(`game.clock.set(${clock})`);
      await adv(0.3);
      await draw();
      await shot(`${name}-${time}`);
    }
    await ev("game.clock.set(0)");
    await adv(0.3);
  };

  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");

  // 岬の道の入口から先まで、操作だけで歩く
  await place(TRAIL[0]);
  let arrived = true;
  for (const spot of TRAIL.slice(1)) arrived = arrived && (await pilot.go(world(spot), { reach: 0.8 }));
  await pilot.release();
  check("岬の先まで歩いて行ける", arrived, await ev("JSON.stringify(game.characters[game.active].position)"));
  await ok("岬の上では泳がない", "game.characters[game.active].depth===0");
  await look(0.6, 0.35, 9);
  await both("cape-tip");

  // 潮だまりで、じっとする
  const [pool] = POOLS;
  await place({ x: pool.x + pool.r + 0.5, z: pool.z });
  await adv(3);
  const found = "Object.keys(JSON.parse(localStorage.getItem('chiikawa-town:field-guide')??'{}').found??{})";
  await ok("じっとすると生き物が見つかり、図鑑に残る", `${found}.length>=1`);
  await look(-1.2, 0.5, 5);
  await both("cape-pool");
  const kept = await ev(`${found}.join()`);

  // 海の家で買って、座る
  await ev("game.shop.wallet.money=500");
  await place(ORDER);
  check("台の前で、注文のボタンが出る", (await prompt()).includes("海の家で注文する"), await prompt());
  await act();
  await ok("品書きが開き、画面に収まる", `(()=>{const r=document.getElementById('snack-bar').getBoundingClientRect();
    return !document.getElementById('snack-bar').hidden&&r.left>=-.5&&r.top>=-.5&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5})()`);
  await shot("cape-menu");
  if (phone) await press("#snack-bar p button");
  else {
    const [x, y] = await middleOf("#snack-bar p button");
    for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    await wait(60);
  }
  await adv(0.3);
  await ok("いすに座る", "game.features.get('snack-bar').rest.seated");
  await adv(8);
  await ok("食べ終えると代金を払い、座ったまま休む", "game.shop.wallet.money<500&&game.features.get('snack-bar').rest.phase==='resting'");
  await both("cape-seat");
  await act();
  await ok("立てる", "!game.features.get('snack-bar').rest.seated");

  // とうだいを建てて、上から眺める
  await ev("localStorage.setItem('chiikawa-town:works',JSON.stringify({paid:{lighthouse:2800}}))");
  await reload();
  await ok("開き直しても、見つけた生き物が図鑑に残る", `${found}.join()===${JSON.stringify(kept)}`);
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  await place({ x: -23.5, z: 11 });
  check("とうだいのそばで、ながめるボタンが出る", (await prompt()).includes("上からながめる"), await prompt());
  await act();
  await adv(0.5);
  await ok("岬の先が画面の中に映る", `(()=>{const p=game.camera.position.clone().set(${world(TIP).x},0.8,${world(TIP).z}).project(game.camera);
    return Math.abs(p.x)<1&&Math.abs(p.y)<1&&p.z<1})()`);
  await both("cape-lighthouse");
  await act();
  await ok("おりられる", "!game.features.get('works').busy");
}
