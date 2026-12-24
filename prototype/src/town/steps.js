// 1刻みで、何をどの順に進めるか。順番を変えると、当たり判定や見た目が1刻みずれるので、ここにまとめる。
import { fadeOccluders, placeCamera } from "../camera.js";
import { turnToward } from "../movement.ts";

// 1周に約2.6秒
const TURN_SPEED = 2.4;

/** @typedef {(dt: number) => { focus: { x: number, y: number, z: number }, distance: number }} ShotStep 進めて、カメラの映す所を返す */

/**
 * @param {{
 *   crew: import("./crew.js").Crew, around: import("./surroundings.ts").Surroundings, screens: import("./screens.ts").Screens,
 *   features: import("../features.ts").Features, camera: any, view: import("./build.js").View, held: any,
 *   shake: import("../shake.ts").Shake, hud: import("../hud.js").MissionHud, clock: import("../daytime.ts").DayClock,
 *   guide: ReturnType<typeof import("../guide.js").createGuide>, touchMenu: ReturnType<typeof import("../touch-menu.js").createTouchMenu>,
 *   walking: ReturnType<typeof import("./on-foot.js").createWalking>, home: ReturnType<typeof import("./home.js").createHome>,
 *   waterside: ReturnType<typeof import("./water.js").createWaterside>, day: ReturnType<typeof import("./daylight.js").createDaylight>,
 *   errands: ReturnType<typeof import("./errands.js").createErrands>,
 *   stepDriving: ShotStep, stepShopping: ShotStep, stepCooking: ShotStep, stepStreets: (dt: number) => void,
 *   showStatus: () => void, hear: (dt: number) => void,
 * }} parts
 */
export function createSteps({
  crew, around, screens, features, camera, view, held, shake, hud, clock, guide, touchMenu, walking, home, waterside, day, errands,
  stepDriving, stepShopping, stepCooking, stepStreets, showStatus, hear,
}) {
  const { shop, notice, ramen, decor, photo, meal, concert, indoors } = screens;
  const { stepOnFoot, stepStrolling, stepFlight } = walking;

  function turnView(dt) {
    const turn = (held.turnLeft ? 1 : 0) - (held.turnRight ? 1 : 0);
    if (!turn) return;
    view.sinceDrag = 0;
    view.yaw += turn * TURN_SPEED * dt;
  }

  /** 部屋の中では、町の車、住人、仲間の散歩、依頼の時間を止める。 */
  function stepIndoors(dt) {
    turnView(dt);
    home.lookAtSpot(dt);
    indoors.step(dt, crew.leader, crew.together, shop.open || decor.open || photo.open || features.busy ? {} : held, home.gaze);
    // 店の中で試着した姿が見えるよう、カメラの方を向く
    if (shop.open) crew.leader.object.rotation.y = turnToward(crew.leader.object.rotation.y, view.yaw, dt * 8);
    photo.step(dt, crew.leader, crew.companions);
    indoors.relax(dt, (c) => photo.open && (crew.together || c === crew.leader));
    stepFlight(dt);
    day.advance(dt);
    indoors.setNight(clock.night);
    guide.update(dt, held, null);
    day.showButton();
    hud.tick(dt);
    showStatus();
  }

  function stepLeader(dt) {
    if (concert.active) return concert.step(dt, [crew.leader, ...crew.companions]);
    if (shop.open) return stepShopping(dt);
    if (ramen.open) return stepCooking(dt);
    if (crew.driving) return stepDriving(dt);
    if (meal.active) return meal.step(dt, crew.leader, crew.companions, held);
    return stepOnFoot(dt, photo.open || features.busy ? {} : held);
  }

  function stepWorld(dt) {
    // 遊びの画面を読む間は、部屋の中でも町ごと止める
    if (features.open) return hud.tick(dt);
    if (indoors.active) return stepIndoors(dt);
    // 掲示板を読む間は町ごと止める。依頼の残り時間も減らさない
    if (notice.open) return hud.tick(dt);
    const shopping = shop.open;
    const cooking = ramen.open;
    around.visit(crew.leader.position);
    if (!shopping && !cooking) {
      stepStreets(dt);
      turnView(dt);
    }
    around.forgetCrowd();
    const playing = concert.active;
    const look = playing ? concert.view : view;
    const usual = stepLeader(dt);
    const { focus, distance } = features.shot ?? usual;
    // 舞台から降りたら、見ていた場所へ滑らずに切り替える
    if (playing && !concert.active) view.target = null;
    if (!shopping) stepFlight(dt);
    stepStrolling(dt);
    photo.step(dt, crew.leader, crew.companions);
    waterside.step(shopping ? 0 : dt);
    placeCamera(camera, look, focus, distance, dt);
    fadeOccluders(around.near.flatMap((v) => v.occluders), camera, look, dt);
    // view は動かさないので、視点を回す操作には響かない
    const jolt = shake.update(dt, shopping || photo.open || touchMenu.open);
    camera.translateX(jolt.x);
    camera.translateY(jolt.y);
    day.step(dt, focus);
    errands.step(shopping || cooking ? 0 : dt);
    showStatus();
  }

  return function step(dt) {
    stepWorld(dt);
    features.step(dt, { indoors: indoors.active, paused: features.open || shop.open || ramen.open || notice.open });
    hear(dt);
  };
}
