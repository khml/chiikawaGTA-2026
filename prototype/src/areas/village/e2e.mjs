// 水車の里を、歩きと車で回る。水車小屋に入って出て、昼と夜と4つの季節を撮る。
import { createPilot } from "../../../e2e/pilot.mjs";

export default async function ({ adv, check, cmd, down, draw, ev, middleOf, ok, phone, shot, up }) {
  const pilot = createPilot({ adv, cmd, down, ev, middleOf, phone, up });
  await ok("水車の里から始まる", "game.area.id==='village'");
  const { x, z } = await ev("game.area.center");
  const me = "game.characters[game.active].position";
  // 町の南の端の先にある、森への通路
  const gate = await ev("game.area.half") + 10;
  const calm = () => ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  const place = async (px, pz) => {
    await ev(`${me}.set(${x + px},0,${z + pz});game.view.target=null`);
    await adv(0.3);
  };
  const look = async (name, clock, { yaw = 0, pitch = 0.36, distance = 13 } = {}) => {
    await ev(`game.clock.set(${clock});Object.assign(game.view,{yaw:${yaw},pitch:${pitch},distance:${distance},target:null})`);
    await adv(1.5);
    await draw();
    await shot(name);
    const [triangles, calls] = await ev("[game.drawn.triangles,game.drawn.calls]");
    console.log(`  ${name}: 三角形${triangles}、描画${calls}回`);
    check(`${name}で描く三角形が上限以内`, triangles <= 894928, `${triangles}`);
  };
  await calm();

  await place(1, 13);
  await look("entry-day", 0);
  await look("entry-night", 300);
  await place(10, 9);
  await look("canal-day", 0, { yaw: 0.9, pitch: 0.5, distance: 12 });
  await look("canal-night", 300, { yaw: 0.9, pitch: 0.5, distance: 12 });
  await ev("game.clock.set(0)");

  await place(1, 18);
  check("歩いて船着き場への口まで行ける", await pilot.go({ x: x + 29, z: z + 20 }, { reach: 1, seconds: 120 }), await ev(`${me}.x.toFixed(1)`));
  await look("pier-gate", 0, { yaw: -Math.PI / 2, pitch: 0.4, distance: 9 });

  await place(1, -0.9);
  const door = await ev("(()=>{const m=game.area.local.landmarks.find(l=>l.room==='mill');return {x:game.area.center.x+m.x+Math.sin(m.face)*(m.r+0.6),z:game.area.center.z+m.z+Math.cos(m.face)*(m.r+0.6)}})()");
  check("水車小屋の戸の前へ歩いて行ける", await pilot.go(door, { reach: 0.6, seconds: 60 }));
  await ok("戸の前で、水車小屋に入るを選べる", "document.getElementById('prompt').textContent.includes('水車小屋に入る')");
  await pilot.use();
  await pilot.release();
  await adv(1);
  await shot("mill-room");
  check("小屋の中で奥へ歩ける", await ev(`${me}.z`) > 0);
  await place(0, 0);
  await ev(`${me}.set(0,0,3)`);
  await adv(0.3);
  await pilot.use();
  await pilot.release();
  await adv(1);
  await ok("水車小屋から外へ出られる", "game.area.id==='village'");

  await ev(`Object.assign(game.cars[0].state,{x:${x + 8},z:${z + gate},heading:Math.PI,speed:0,steer:0})`);
  await place(9.4, gate);
  await pilot.use();
  await adv(1);
  await ok("通路で車に乗れる", "game.driving===0");
  check("車で里の道の北まで行ける", await pilot.go({ x: x - 2, z: z - 19 }, { reach: 3, seconds: 180 }));
  await pilot.stop();
  await pilot.use();
  await adv(1);

  for (const season of ["spring", "summer", "autumn", "winter"]) {
    await ev(`game.features.get('weather').choose('${season}')`);
    await place(2, 14);
    await look(`season-${season}`, 0, { yaw: 0.25, pitch: 0.55, distance: 16 });
  }
  await ev("game.features.get('weather').choose(null)");
}
