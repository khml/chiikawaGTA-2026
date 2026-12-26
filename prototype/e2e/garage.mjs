// ガレージで車、色、飾りを選び、その車で走って、開き直しても残る。
import { GARAGE } from "../src/features/garage.js";
import { meadow } from "../src/areas/meadow/area.ts";
import { door } from "./spots.mjs";

export default async function ({ adv, check, cmd, down, draw, ev, go, middleOf, ok, phone, put, reload, shot, tap, up }) {
  /** スマートフォンは指で、PCはマウスで押す。 */
  const press = async (selector) => {
    await ev(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: "center" })`);
    const [x, y] = await middleOf(selector);
    if (phone) {
      await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
    await adv(0.2);
  };
  const pick = (label) => press(`#garage button[aria-label^="${label}"]`);
  const openGarage = async () => {
    await go(GARAGE.x - 1.6, GARAGE.z);
    await adv(0.5);
    if (phone) await press("#prompt");
    else await tap("KeyE", "e");
    await adv(1);
  };

  await ev("game.traffic.cars.length=0; game.board.money=6000; window.plainPosition={...game.cars[0].state}");
  await go(GARAGE.x - 3, GARAGE.z + 1);
  await adv(0.5);
  await shot("0outside");
  await go(GARAGE.x - 1.6, GARAGE.z);
  await adv(0.5);
  await ok("ガレージの前で、行動ボタンの案内が出る", "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('ガレージ')");
  await openGarage();
  await ok("ガレージの画面が開く", "!document.getElementById('garage').hidden");
  await draw();
  const plainDrawn = await ev("game.drawn.triangles");
  await shot("1open");

  await ok("画面が左右にはみ出さず、押す所は40px以上", `(()=>{const box=document.getElementById('garage').getBoundingClientRect();
    return box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight+.5
      &&document.getElementById('garage').scrollWidth<=document.getElementById('garage').clientWidth
      &&[...document.querySelectorAll('#garage button')].every(b=>{const r=b.getBoundingClientRect();return r.width>=40&&r.height>=39.5})})()`);

  await press("#garage .choices button:nth-child(1)");
  for (const [type, shotName] of [["まめ車", "2mame"], ["にもつ車", "3nimotsu"], ["はやて車", "4hayate"], ["のはら車", "5nohara"]]) {
    await pick(`車：${type}`);
    await shot(shotName);
  }
  await pick("車：にもつ車");
  await pick("色：むらさき");
  await pick("屋根の旗：旗");
  await pick("荷台：荷台");
  await pick("ステッカー：星");
  await pick("灯りの色：もも");
  await draw();
  const dressedDrawn = await ev("game.drawn.triangles");
  await shot("6dressed");
  check("飾っても、描く三角形は元の画面の1.2倍以内", dressedDrawn <= plainDrawn * 1.2, `${dressedDrawn}/${plainDrawn}`);
  await ok("選んだ車の代金だけが減る", "game.board.money===6000-600-700-1200-900-100-150-200-100-150");
  await ok("選んだ車は、荷物を2つ積める", "game.cars[0].traits.cargo===2&&game.cars[0].color==='#c7aee8'");
  if (phone) await press("#garage header button");
  else await tap("KeyE", "e");
  await adv(0.5);
  await ok("閉じると、車は元の場所に戻る", `document.getElementById('garage').hidden
    &&Math.hypot(game.cars[0].object.position.x-plainPosition.x,game.cars[0].object.position.z-plainPosition.z)<.01&&game.characters[0].object.visible`);

  await go(door.x, door.z);
  await adv(0.5);
  if (phone) await press("#prompt");
  else await tap("KeyE", "e");
  await adv(1);
  await ok("選んだ車に乗れる", "game.driving===0");
  // 停めた所の向きに左右されないよう、道の上から走り出す
  const road = meadow.roadside("E", "F", 0.12);
  await put(road.x, road.z, road.heading);
  await adv(0.1);
  const from = await ev("({...game.cars[0].state})");
  if (phone) {
    const [x, y] = await middleOf("#stick");
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - 60 }] });
    await adv(1.5);
    await shot("7drive");
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await down("KeyW", "w");
    await adv(1.5);
    await shot("7drive");
    await up("KeyW", "w");
  }
  const moved = await ev(`Math.hypot(game.cars[0].state.x-(${from.x}),game.cars[0].state.z-(${from.z}))`);
  check("選んだ車で走れる", moved > 2, `${moved}`);

  await reload();
  await adv(0.3);
  await ok("開き直しても、車の種類、色、飾り、お金が残る", `game.cars[0].traits.cargo===2&&game.cars[0].color==='#c7aee8'
    &&game.board.money===6000-600-700-1200-900-100-150-200-100-150
    &&game.features.get('garage')!==undefined&&JSON.parse(localStorage.getItem('chiikawa-town:garage')).cars[0].flag==='on'`);
  await openGarage();
  await press("#garage .choices button:nth-child(1)");
  await ok("開き直したあとも、選んだ物が押された形になる", `['車：にもつ車','屋根の旗：旗','荷台：荷台','ステッカー：星'].every(l=>document.querySelector('#garage button[aria-label^="'+l+'"]').getAttribute('aria-pressed')==='true')`);
  await shot("8reload");
}
