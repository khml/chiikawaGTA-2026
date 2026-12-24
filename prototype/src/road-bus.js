// 道を走るバス（草原の中を回るバス、町めぐりバス）に共通の、周りの見方、席、降り方。進み方は bus.ts、乗り降りは line-ride.js。
import * as THREE from "three";
import { FLOOR, PASSENGER_SEATS, SEATS } from "./areas/meadow/bus-view.js";
import { stopSolids } from "./areas/meadow/bus.ts";
import { alightSpots, besideStop, stopLines } from "./bus.ts";
import { createLineRide } from "./line-ride.js";
import { sightOf } from "./sight.ts";
import { gradeAlong, groundAt } from "./terrain.ts";
import { forwardOf, leftOf } from "./vehicle.ts";

// 停留所の印の上に立っていなくても、長いすや標識のそばなら乗れる
const REACH = 2.4;
const LOOK_DISTANCE = 7.5;
// これより遠いバスは小さく、飛び飛びに進んでも分からない
const CLOSE_METERS = 45;
const SHOW_METERS = 140;

/**
 * live は、バスを動かしてよいか。names は草原で通る分かれ目の順で、信号の停止線を引くのに使う。others は、もう1つの路線の id。
 * @param {any} town
 * @param {{ id: string, vehicle: string, standName: string, bus: import("./bus.ts").Bus, stops: any[], names: string[],
 *   model: { group: THREE.Group, roof: THREE.Object3D }, live: () => boolean, others: string }} parts
 */
export function createRoadBus(town, { id, vehicle, standName, bus, stops, names, model, live, others }) {
  const [meadow] = town.views;
  const signs = stopSolids(stops);
  const lines = stopLines(bus.line, meadow.traffic.lanes, names);

  const vehicles = () => bus.circles();
  const roadIn = (views) => ({
    cars: [...views.flatMap(({ traffic }) => traffic.circles), ...(town.features.get(others)?.vehicles ?? [])],
    // 草原が止まっている間は信号も変わらず、赤の前で待つと動けなくなる
    signals: views.includes(meadow) ? lines.map(({ at, lane }) => ({ at, light: meadow.traffic.lightFor(lane) })) : [],
    things: [
      ...town.cars.flatMap((car) => car.circles), ...town.around.lending.circles, ...views.flatMap(({ villagers }) => villagers.circles), ...town.crew.walkers,
    ],
    // 道をふさがれたときにしか使わないので、そのときだけ集める
    get walls() { return town.obstacles().filter((o) => o.kind !== "bus"); },
  });
  // 早送りの先の町は止まっているが、そこの車に重ねて着かせない
  const everywhere = () => roadIn(town.views);
  // 町の車が出発位置にいたら、その手前から走り出す
  bus.warp(bus.at, everywhere());

  /** 道の側にカメラがあると、止まっているバスが降りた子を隠すので、そのときだけ停留所の外側へ回す。 */
  function lookFromSide(heading) {
    const left = leftOf(heading);
    const outside = Math.atan2(-left.x, -left.z);
    if (Math.cos(town.view.yaw - outside) < 0.3) town.view.yaw = outside + 0.6;
  }

  const distance = () => {
    const { x, z } = bus.pose();
    return Math.hypot(x - town.leader.position.x, z - town.leader.position.z);
  };

  const ride = createLineRide(town, {
    id, vehicle, standName, bus, stands: stops, reach: REACH, road: everywhere, look: "plain",
    offered: stops.map((_, i) => i), seats: SEATS, guestSeats: PASSENGER_SEATS,
    seatOf([left, forward], pose) {
      const f = forwardOf(pose.heading);
      const l = leftOf(pose.heading);
      const [x, z] = [pose.x + f.x * forward + l.x * left, pose.z + f.z * forward + l.z * left];
      return new THREE.Vector3(x, groundAt(x, z) + FLOOR, z);
    },
    // 降りた住人は、道に沿って歩いていく。道と反対へ歩くと、建物の場所へ入る
    waitingAt: (stop, i, walked) => ({
      ...besideStop(stops[stop], -1.8 - i * 0.6 - walked, -0.1), toward: stops[stop].heading + Math.PI / 2, away: stops[stop].heading + Math.PI,
    }),
    land(riders, stop, pose) {
      const spots = alightSpots(bus, pose, stop === null ? null : stops[stop], riders.length, {
        walls: town.obstacles().filter((o) => o.kind !== "bus"),
        others: [...town.cars.flatMap((car) => car.circles), ...town.movers(), ...town.crew.walkers],
        bounds: town.bounds,
      });
      riders.forEach((c, i) => c.getOff(spots[i]));
      if (stop !== null) lookFromSide(stops[stop].heading);
    },
    place(pose) {
      const f = forwardOf(pose.heading);
      model.group.position.set(pose.x, groundAt(pose.x, pose.z), pose.z);
      model.group.rotation.set(-Math.atan(gradeAlong(pose.x, pose.z, f.x, f.z)), pose.heading, 0, "YXZ");
      model.group.visible = distance() < SHOW_METERS;
      // 上から見下ろすと、屋根で乗っている子が隠れる
      model.roof.visible = !(ride.riding() && town.view.pitch > 0.55);
    },
  });

  return {
    id,
    bus,
    stands: stops,
    get every() { return ride.riding() || distance() < CLOSE_METERS ? 0 : 1 / 15; },
    get riding() { return ride.riding(); },
    get aboard() { return ride.riding(); },
    get open() { return ride.open; },
    get box() { return ride.box; },
    close: ride.close,
    get busy() { return ride.busy; },
    get vehicles() { return vehicles(); },
    get solids() { return [...vehicles(), ...signs]; },
    moving: [model.group, ...ride.figures],
    get shot() {
      if (!ride.riding()) return null;
      const { x, z } = bus.pose();
      return { focus: { x, y: groundAt(x, z) + 1.2, z }, distance: Math.max(LOOK_DISTANCE, town.view.distance * 1.6) };
    },
    target: (at) => (live() ? ride.target(at) : null),
    step(dt, { indoors, paused }) {
      if (indoors || paused || !live()) return;
      // ぶつけた相手がバスなら、少し止まる
      if (town.driving?.state.hits?.some(({ target }) => target.kind === "bus") && distance() < LOOK_DISTANCE) bus.bump();
      ride.step(dt, bus.update(dt, roadIn(town.near), sightOf(town.camera)));
    },
  };
}
