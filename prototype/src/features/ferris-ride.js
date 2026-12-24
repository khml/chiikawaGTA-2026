// 観覧車に仲間と乗る。町づくりの「かんらんしゃのりば」（town-works.js）から呼ぶ。
import * as THREE from "three";
import { ferris } from "../areas/festival/area.ts";
import { WHEEL_SPEED } from "../areas/festival/view.js";
import { landingSpot } from "../flying.ts";

/** ゴンドラは幅約1.2mなので、1台に2人まで。 */
const PER_GONDOLA = 2;
const SHOULDER = 0.36;
/** ゴンドラの軸から、かごの底まで。view.js のかごの形に合わせる。 */
const FLOOR = -1.3;
// 乗り場の円の外で、広場の側
const EXIT_REACH = 1.5;

/** station は乗り場の位置（世界の座標）。乗れないときは null。 */
export function rideWheel(town, station) {
  if (town.features.get("friends")?.playing) {
    town.say("いまの遊びが終わってから、乗ろう");
    return null;
  }
  const view = town.views.find(({ area }) => area.id === "festival");
  const center = view.area.center;
  const angleOf = (i) => (view.time ?? 0) * WHEEL_SPEED + (i / ferris.gondolas) * Math.PI * 2;
  const gondolaAt = (i) => ({
    x: center.x + ferris.x, y: ferris.hub + Math.cos(angleOf(i)) * ferris.radius, z: center.z + ferris.z + Math.sin(angleOf(i)) * ferris.radius,
  });
  // いちばん下の2台。となりどうしになる
  const lowest = Array.from({ length: ferris.gondolas }, (_, i) => i).sort((a, b) => Math.cos(angleOf(a)) - Math.cos(angleOf(b)));
  const from = angleOf(lowest[0]);
  const riders = [];
  const used = () => lowest.slice(0, Math.ceil(riders.length / PER_GONDOLA));

  function join(characters) {
    for (const who of characters.slice(0, PER_GONDOLA * 2 - riders.length)) {
      who.startRiding();
      riders.push(who);
    }
    view.detail.userData.wheel?.open(used());
  }

  function seat(dt) {
    riders.forEach((who, k) => {
      const at = gondolaAt(lowest[Math.floor(k / PER_GONDOLA)]);
      const side = k % PER_GONDOLA ? SHOULDER : -SHOULDER;
      // カメラのある西（広場の側）を向き、顔と町の景色が見えるようにする
      who.ride(dt, new THREE.Vector3(at.x, at.y + FLOOR, at.z + side), -Math.PI / 2);
    });
  }

  join(town.together ? [town.leader, ...town.characters.filter((c) => c !== town.leader)] : [town.leader]);
  town.say("観覧車に乗ったよ");

  return {
    seated: true, ground: station, yaw: -Math.PI / 2, pitch: 0.1,
    get distance() { return used().length > 1 ? 11 : 8; },
    focus() {
      const points = used().map(gondolaAt);
      const mean = (key) => points.reduce((sum, p) => sum + p[key], 0) / points.length;
      return { x: mean("x"), y: mean("y") - 0.6, z: mean("z") };
    },
    over: () => angleOf(lowest[0]) - from >= Math.PI * 2,
    step(dt) {
      // 乗ったあとに呼ばれた仲間も、空いた席に乗る
      if (town.together && riders.length < town.characters.length) join(town.characters.filter((c) => !riders.includes(c)));
      seat(dt);
    },
    leave() {
      const taken = [];
      riders.forEach((who, k) => {
        const angle = -Math.PI / 2 + (k % 2 ? (k + 1) / 2 : -k / 2) * 0.6;
        const spot = landingSpot({ x: station.x + Math.sin(angle) * EXIT_REACH, z: station.z + Math.cos(angle) * EXIT_REACH }, {
          obstacles: [...town.obstacles(), ...town.movers(), ...town.cars.flatMap((car) => car.circles), ...taken],
          walls: [], bounds: town.bounds, fallback: { x: station.x - EXIT_REACH, z: station.z },
        });
        who.getOff(spot);
        taken.push({ ...spot, r: 0.4 });
      });
      view.detail.userData.wheel?.open([]);
      riders.length = 0;
      town.crew.strolls.forEach((stroll) => stroll.stop());
      town.view.target = null;
    },
  };
}
