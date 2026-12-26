// 試しの坂（#slope）で、歩く、走る、車で上り下りする、止まるを、キーかタッチの操作で確かめる。
import { WALK_SPEED } from "../src/character.js";
import { createPilot } from "./pilot.mjs";
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.walls, paths.frames, paths.camera, paths.character, paths.driving, paths.onFoot, paths.terrain,
    paths.river],
  suites: byScreen("slope", [undefined, PHONES[0]], { hash: "#slope" }),
};

export default async function ({ adv, check, cmd, down, ev, middleOf, ok, phone, shot, up }) {
  const pilot = createPilot({ adv, cmd, down, ev, middleOf, phone, up });
  await ok("試しの坂から始まる", "game.areas.length===2&&game.area.id==='_slope'");
  const { x: cx, z: cz } = await ev("game.areas[1].center");
  const me = "game.characters[game.active].position";
  /** エリアの中心から見た所へ置き、北（yaw 0）か南（yaw π）を向かせる。 */
  const standAt = async (x, z, yaw) => {
    await ev(`${me}.set(${cx + x},0,${cz + z});Object.assign(game.view,{yaw:${yaw},pitch:0.32,target:null})`);
    await adv(0.2);
  };
  const walkFor = async (seconds) => {
    await pilot.walk(0);
    await adv(seconds);
  };
  const stop = async () => {
    await pilot.walk(null);
    await adv(0.5);
  };
  await ev("game.views[1].traffic.cars.length=0");

  await standAt(20, 8, 0);
  await walkFor(3);
  await shot("walk-up");
  await walkFor(4);
  await stop();
  await ok("急な坂を走って上れる", `${me}.y>3.5`);
  await ev("game.view.yaw=Math.PI");
  await walkFor(7);
  await stop();
  await ok("急な坂を下りられる", `${me}.y<0.5`);

  /** 走らずに歩き続けて、高さが条件を満たすまで進む。その間に出た、いちばん速い歩みを返す。 */
  const strollUntil = async (arrived) => {
    let fastest = 0;
    await pilot.walk(0, { stroll: true });
    for (let t = 0; t < 30 && !(await ev(`${me}.y${arrived}`)); t += 0.5) {
      await adv(0.5);
      fastest = Math.max(fastest, await ev("game.characters[game.active].speed"));
    }
    await stop();
    return fastest;
  };
  await standAt(20, 8, 0);
  const upward = await strollUntil(">3.5");
  await ok("急な坂を歩いて上れる", `${me}.y>3.5`);
  await ev("game.view.yaw=Math.PI");
  const downward = await strollUntil("<0.5");
  await ok("急な坂を歩いて下りられる", `${me}.y<0.5`);
  check("上り下りの間は、走らず歩く速さ", [upward, downward].every((v) => v > 0.3 && v <= WALK_SPEED * 1.05), `${upward} ${downward}`);

  await standAt(0, 3, 0);
  await walkFor(4);
  await stop();
  check("崖は上れない", (await ev(`${me}.y`)) < 0.1, `${await ev(`${me}.y`)}`);
  await shot("cliff");

  // 崖を背にすると、カメラは崖の側に回る
  await standAt(0, 0.5, Math.PI);
  await adv(0.5);
  await ok("カメラが崖の上へ逃げる", "game.camera.position.y>4");
  await shot("camera");

  // 西のゆるい坂の下に車を置き、横に立って乗る
  await ev(`Object.assign(game.cars[0].state,{x:${cx - 20},z:${cz + 11},heading:Math.PI,speed:0,steer:0})`);
  await standAt(-18.5, 11, 0);
  await adv(0.5);
  await pilot.use();
  await adv(1);
  await ok("車に乗れる", "game.driving===0");
  await pilot.drive("gas");
  await adv(1.5);
  await shot("car-up");
  await ok("坂に沿って車体が傾く", "Math.abs(game.cars[0].tilt.x)+Math.abs(game.cars[0].tilt.z)>0.03");
  await adv(2);
  await ok("車で坂を上れる", "game.cars[0].object.position.y>2");
  for (let i = 0; i < 20 && Math.abs(await ev("game.cars[0].state.speed")) > 0.6; i++) {
    await pilot.drive("brake", 0, await ev("game.cars[0].state.speed"));
    await adv(0.1);
  }
  await pilot.release();
  await adv(2);
  const stopped = await ev("[game.cars[0].state.x,game.cars[0].state.z]");
  await adv(2);
  const later = await ev("[game.cars[0].state.x,game.cars[0].state.z]");
  check("坂の途中で止まっていられる", Math.hypot(later[0] - stopped[0], later[1] - stopped[1]) < 0.1, `${stopped} ${later}`);
  for (let i = 0; i < 12; i++) {
    await pilot.drive("back", 0, await ev("game.cars[0].state.speed"));
    await adv(0.5);
  }
  await pilot.release();
  await ok("車で坂を下りられる", "game.cars[0].object.position.y<2");
  await shot("car-down");
}
