// 車を運転する。
import { ROAD_WIDTH } from "../layout.js";
import { hitSounds } from "../impact-sounds.ts";
import { turnToward } from "../movement.ts";
import { shove } from "../shove.ts";
import { groundAt } from "../terrain.ts";
import { drivingInput } from "../touch.js";

// 視点を手で動かした直後は、カメラを勝手に車の後ろへ戻さない
const CAMERA_REST_SECONDS = 1.5;

/**
 * @param {{
 *   crew: import("./crew.js").Crew, around: import("./surroundings.js").Surroundings, spare: import("../car.js").Car,
 *   destruction: import("../destruction.ts").Destruction, shake: import("../shake.ts").Shake, listener: import("../sounds.ts").Listener,
 *   hud: import("../hud.js").MissionHud, view: import("./build.js").View, held: any,
 * }} parts
 */
export function createDriving({ crew, around, spare, destruction, shake, listener, hud, view, held }) {
  const { bounds } = crew;
  const { world } = around;

  return function stepDriving(dt) {
    const { driving, seated } = crew;
    const walls = around.obstacles();
    const solid = [...walls, ...crew.parked.flatMap((c) => c.circles), ...around.near.flatMap(({ traffic }) => traffic.circles)];
    const roadGap = (p) => world.areaAt(p)?.distanceToRoad(p) ?? 0;
    const yields = (contact, mover) => contact.target.owner && shove(contact, mover,
      { walls, bounds, roadGap, others: solid.filter((o) => o.owner && o.owner !== contact.target.owner) });
    driving.onRough = roadGap(driving.state) > ROAD_WIDTH / 2;
    driving.update(dt, crew.leaving ? { brake: true } : drivingInput(held), solid, bounds, destruction.fragilityOf, yields);
    destruction.apply(driving.state.hits, solid);
    shake.hit(driving.state.hits);
    for (const { name, ...sound } of hitSounds(driving.state.hits)) listener.emit(name, sound);
    seated.forEach((c, i) => c.ride(dt, driving.seat(i), driving.state.heading, driving.tilt));
    // 屋根つきの車は頭が屋根を突き抜けるので、町の車と同じく乗っている姿を見せない
    if (driving === spare) seated.forEach((c) => (c.object.visible = false));

    const { x, z, heading, speed } = driving.state;
    view.sinceDrag += dt;
    if (view.sinceDrag > CAMERA_REST_SECONDS && speed > 0.5) {
      view.yaw = turnToward(view.yaw, heading + Math.PI, dt * 2.5);
    }
    const wrecked = driving.damage.wrecked;
    if (wrecked && speed === 0) hud.announce({ type: "wrecked" });
    if ((crew.leaving || wrecked) && speed === 0) crew.getOff();
    return { focus: { x, y: groundAt(x, z) + 0.9, z }, distance: view.distance * 1.5 };
  };
}
