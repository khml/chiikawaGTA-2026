// 森への橋を歩きと車で渡り、川の見える所を昼と夜に撮り、描く量を測る。
import { createPilot } from "./pilot.mjs";

const LIMIT = 745774 * 1.2;

export default async function ({ adv, check, cmd, down, draw, ev, middleOf, ok, phone, shot, up }) {
  const pilot = createPilot({ adv, cmd, down, ev, middleOf, phone, up });
  const me = "game.characters[game.active].position";
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  await ev("document.querySelectorAll('button').forEach(b=>b.textContent==='とばす'&&b.click())");
  const place = async (x, z) => {
    await ev(`${me}.set(${x},0,${z});game.view.target=null`);
    await adv(1.2);
  };
  const look = async (name, { x, z, yaw, pitch = 0.25, distance = 7, clock = 100 }) => {
    await place(x, z);
    await ev(`game.clock.set(${clock});Object.assign(game.view,{yaw:${yaw},pitch:${pitch},distance:${distance},target:null})`);
    await adv(0.8);
    await draw();
    await shot(name);
    const triangles = await ev("game.drawn.triangles");
    console.log(`  ${name}: 三角形${triangles}、描画${await ev("game.drawn.calls")}回`);
    check(`${name}で描く三角形が上限以内`, triangles <= LIMIT, `${triangles}`);
  };

  await place(-54, 1);
  await ev("document.getElementById('left').style.visibility='hidden'");
  await pilot.go({ x: -70, z: 1 }, { reach: 1.5, seconds: 30 });
  await ok("橋の真ん中では、川より高い所を歩く", `${me}.y>1.6`);
  check("橋を歩いて森側へ渡れる", await pilot.go({ x: -86, z: 1 }, { reach: 2, seconds: 40 }), await ev(`${me}.x.toFixed(1)`));
  await ok("渡り終えると、地面の高さへ戻る", `${me}.y<0.1`);

  await ev("Object.assign(game.cars[0].state,{x:-52,z:1,heading:-Math.PI/2,speed:0})");
  await place(-52, 2.8);
  await pilot.use();
  await ok("車に乗れる", "game.driving===0");
  await pilot.go({ x: -70, z: 1 }, { reach: 2.5, seconds: 30 });
  await ok("車でも、橋の上では川より高い所を走る", "game.cars[0].object.position.y>1.2");
  check("車で森側へ渡れる", await pilot.go({ x: -85, z: 1 }, { reach: 3, seconds: 30 }), await ev("game.cars[0].state.x.toFixed(1)"));
  await pilot.stop();
  await pilot.use();
  await adv(1);

  await look("bridge-day", { x: -62, z: -3, yaw: 0.9 });
  await look("bridge-river", { x: -70, z: -3, yaw: 0, pitch: 0.3 });
  await look("bridge-night", { x: -70, z: 5, yaw: Math.PI, clock: 330, pitch: 0.3 });
  await look("mountain-foot", { x: -43, z: -190, yaw: 1.6, pitch: 0.5, distance: 9 });
  await look("beach-mouth", { x: -28, z: 122, yaw: 1.6, pitch: 0.5, distance: 9 });

  await place(-70, 1);
  check("川の区切りは、近い所だけを描く",
    await ev("(({pieces})=>{const seen=pieces.filter(p=>p.group?.visible).length;return seen>3&&seen<pieces.length})(game.features.get('river'))"));
}
