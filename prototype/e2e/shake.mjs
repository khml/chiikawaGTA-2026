// 強くぶつかると画面が短く揺れ、揺れを減らす設定の機器と、メニューを開いている間は揺れない。
import { door } from "./spots.mjs";
import { meadow } from "../src/areas/meadow/area.ts";
import { paths } from "./paths.mjs";
import { PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.spots, paths.frames, paths.camera, paths.driving, paths.tuning, paths.shake],
  suites: [{ name: "shake" }],
  more: [{ name: "shake-390x844", file: "shake", phone: PHONES[0] }],
};

const road = meadow.roadside("E", "F", 0.3);
// カメラが、視点の向きの線から外れている距離。揺れは画面の上下左右にだけずらすので、距離の指定によらずに測れる
const OFF = `(({yaw,pitch,target},p)=>{const d=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const v=[p.x-target.x,p.y-target.y,p.z-target.z],along=v[0]*d[0]+v[1]*d[1]+v[2]*d[2];
  return Math.hypot(v[0]-along*d[0],v[1]-along*d[1],v[2]-along*d[2])})(game.view,game.camera.position)`;

export default async function ({ adv, check, cmd, ev, go, ok, phone, put, tap }) {
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  await go(door.x, door.z);
  await adv(0.2);
  await tap("KeyE", "e");
  await adv(1);
  await ok("車に乗る", "game.driving===0");

  /** 前に置いた車へ最高速でぶつけて、そのあと1秒の、ずれの最大と最後を返す。 */
  const crash = async () => {
    await put(road.x, road.z, road.heading);
    await ev(`(()=>{const t=game.cars[1].state,h=${road.heading};
      Object.assign(t,{x:${road.x}+Math.sin(h)*3.2,z:${road.z}+Math.cos(h)*3.2,heading:h,speed:0});delete t.push;game.cars[1].place()})()`);
    await adv(1);
    await ev("game.cars[0].damage.repair();game.cars[0].state.speed=8");
    return ev(`(()=>{let most=0;for(let i=0;i<60;i++){game.advance(1/60);most=Math.max(most,${OFF})}
      return [most,${OFF},game.cars[0].damage.amount]})()`);
  };

  const [most, after, amount] = await crash();
  check("強くぶつかると画面が揺れる", amount > 0 && most > 0.02 && most < 0.2, `${most} 傷み${amount}`);
  check("揺れはすぐ止まる", after < 0.001, `${after}`);

  if (phone) {
    await ev("document.getElementById('menu-button').click()");
    await ok("メニューが開く", "!document.getElementById('menu').hidden");
    const [open, , hurt] = await crash();
    check("メニューを開いている間は、ぶつかっても揺れない", hurt > 0 && open < 0.001, `${open} 傷み${hurt}`);
    await ev("document.getElementById('menu-button').click()");
  }

  await cmd("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  const [still, , again] = await crash();
  check("揺れを減らす設定では、ぶつかっても揺れない", again > 0 && still < 0.001, `${still} 傷み${again}`);
}
