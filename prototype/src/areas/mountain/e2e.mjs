// 町から頂上まで歩きと車で行き、頂上からの眺めを昼と夜に撮り、頂上へ届ける依頼を終える。
import { createPilot } from "../../../e2e/pilot.mjs";

export default async function ({ adv, check, cmd, down, draw, ev, go, middleOf, ok, phone, shot, up }) {
  const pilot = createPilot({ adv, cmd, down, ev, middleOf, phone, up });
  await ok("山から始まる", "game.area.id==='mountain'");
  const { x, z } = await ev("game.area.center");
  const me = "game.characters[game.active].position";
  const top = { x, z: z - 20 };
  const calm = () => ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  const place = async (px, pz) => {
    await ev(`${me}.set(${px},0,${pz});game.view.target=null`);
    await adv(0.3);
  };
  /** 頂上の広場から、町のある南を向く。 */
  const look = async (name, clock, yaw = Math.PI) => {
    const aim = name.startsWith("scope") ? "" : `;Object.assign(game.view,{yaw:${yaw},pitch:0.22,distance:6,target:null})`;
    await ev(`game.clock.set(${clock})${aim}`);
    await adv(1.5);
    await draw();
    await shot(name);
    const [triangles, calls] = await ev("[game.drawn.triangles,game.drawn.calls]");
    console.log(`  ${name}: 三角形${triangles}、描画${calls}回、位置${await ev(`[${me}.x.toFixed(1),${me}.z.toFixed(1)].join()`)}、向き${yaw.toFixed(2)}`);
    check(`${name}で描く三角形が上限以内`, triangles <= 745774 * 1.2, `${triangles}`);
  };
  await calm();

  await place(1, -40);
  check("町から頂上まで歩いて行ける", await pilot.go(top, { reach: 1.5, seconds: 240 }), await ev(`${me}.z.toFixed(1)`));
  await ok("歩いて頂上に着くと、高い所にいる", `game.area.id==='mountain'&&${me}.y>8`);

  await ev("document.querySelectorAll('button').forEach(b=>b.textContent==='とばす'&&b.click())");
  await place(x, z - 6);
  await ok("頂上では、遠くまで描く", "game.camera.far>300");
  await look("top-day", 0);
  await look("top-night", 300);
  await place(x + 2.5, z - 6.8);
  await ev("game.clock.set(0)");
  await ok("望遠鏡のそばで、町をながめるを選べる", "document.getElementById('prompt').textContent.includes('町をながめる')");
  await pilot.use();
  await pilot.release();
  await look("scope-day", 0);
  await look("scope-night", 300);
  await pilot.use();
  await pilot.release();
  await adv(0.3);
  await ok("ながめるのをやめると、視野が戻る", "game.camera.fov>30");
  await ev("game.clock.set(0)");

  await place(x, z + 31);
  await look("foot-day", 0, 0);
  await look("foot-night", 300, 0);
  await ev("game.clock.set(0)");

  await ev(`Object.assign(game.cars[0].state,{x:1,z:-40,heading:Math.PI,speed:0,steer:0})`);
  await place(2.4, -40);
  await pilot.use();
  await adv(1);
  await ok("町で車に乗れる", "game.driving===0");
  check("町から頂上まで車で行ける", await pilot.go(top, { reach: 3, seconds: 240 }), await ev("game.cars[0].state.z.toFixed(1)"));
  await ok("車で頂上に着くと、高い所にいる", "game.cars[0].object.position.y>7.5");
  await pilot.stop();
  await shot("top-car");
  await pilot.use();
  await adv(1);
  await ok("頂上で車を降りられる", "game.driving===-1");

  for (const season of ["spring", "summer", "autumn", "winter"]) {
    await ev(`game.features.get('weather').choose('${season}')`);
    await place(x - 2, z + 24);
    await ev("Object.assign(game.view,{yaw:0.5,pitch:0.4,distance:9,target:null})");
    await adv(0.5);
    await shot(`village-${season}`);
  }
  await ev("game.features.get('weather').set('snow')");
  for (const [name, seconds] of [["snow-start", 20], ["snow-deep", 60]]) {
    await adv(seconds);
    await place(x, z + 34);
    await ev("Object.assign(game.view,{yaw:0,pitch:0.3,distance:14,target:null})");
    await adv(0.3);
    await shot(name);
  }

  await ev("game.features.get('weather').set(null);game.features.get('weather').choose(null)");
  const stages = await ev("game.area.missions[0].stages.map(s=>s.targets)");
  const start = await ev("game.area.missions[0].start");
  await go(start.x, start.z);
  await adv(0.2);
  await ok("朝市の荷上げが始まる", "game.board.active&&document.getElementById('mission-title').textContent.includes('朝市')");
  for (const target of stages.flat()) {
    await go(target.x, target.z);
    await adv(0.3);
  }
  await ok("頂上へ届けると報酬がもらえる", "!game.board.active&&game.board.money>=150");
}
