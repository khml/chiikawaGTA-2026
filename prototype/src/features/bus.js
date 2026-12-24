// 草原を1周するバス。停留所で乗り降りし、行き先まで早送りもできる。進み方の決まりは bus.ts、乗り降りは line-ride.js。
import * as THREE from "three";
import { createBusModel, FLOOR, PASSENGER_SEATS, SEATS } from "../areas/meadow/bus-view.js";
import { BUS_ROUTE, stopSolids } from "../areas/meadow/bus.js";
import { alightSpots, besideStop, Bus, loopLine, stopLines } from "../bus.ts";
import { createLineRide } from "../line-ride.js";
import { sightOf } from "../sight.ts";
import { forwardOf, leftOf } from "../vehicle.ts";

// 停留所の印の上に立っていなくても、長いすや標識のそばなら乗れる
const REACH = 2.4;
const LOOK_DISTANCE = 7.5;
// これより遠いバスは小さく、飛び飛びに進んでも分からない
const CLOSE_METERS = 45;

export function create(town) {
  const area = town.areas[0];
  const places = area.outskirts?.reserved.busStops;
  if (!places) return { id: "bus" };
  const view = town.views[0];
  const stops = places.map((stop) => ({ ...stop, x: stop.x + area.center.x, z: stop.z + area.center.z }));
  const signs = stopSolids(stops);
  const bus = new Bus(loopLine(view.traffic.lanes, view.traffic.paths, BUS_ROUTE), stops);
  const model = createBusModel(town.scene);
  const lines = stopLines(bus.line, view.traffic.lanes, BUS_ROUTE);

  const vehicles = () => bus.circles();
  const things = () => [
    ...town.cars.flatMap((car) => car.circles), ...town.around.lending.circles, ...view.villagers.circles, ...town.crew.walkers,
  ];
  const road = () => ({
    cars: view.traffic.circles,
    signals: lines.map(({ at, lane }) => ({ at, light: view.traffic.lightFor(lane) })),
    things: things(),
    // 道をふさがれたときにしか使わないので、そのときだけ集める
    get walls() { return town.obstacles().filter((o) => o.kind !== "bus"); },
  });
  // 町の車が出発位置にいたら、その手前から走り出す
  bus.warp(0, road());

  /** 町の車が動いていない間は、バスも止める。 */
  const live = () => town.near.includes(view);

  /** 道の側にカメラがあると、止まっているバスが降りた子を隠すので、そのときだけ停留所の外側へ回す。 */
  function lookFromSide(heading) {
    const left = leftOf(heading);
    const outside = Math.atan2(-left.x, -left.z);
    if (Math.cos(town.view.yaw - outside) < 0.3) town.view.yaw = outside + 0.6;
  }

  const ride = createLineRide(town, {
    id: "bus", vehicle: "バス", standName: "バス停", bus, stands: stops, reach: REACH, road, look: "plain",
    offered: stops.map((_, i) => i), seats: SEATS, guestSeats: PASSENGER_SEATS,
    seatOf([left, forward], pose) {
      const f = forwardOf(pose.heading);
      const l = leftOf(pose.heading);
      return new THREE.Vector3(pose.x + f.x * forward + l.x * left, FLOOR, pose.z + f.z * forward + l.z * left);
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
      model.group.position.set(pose.x, 0, pose.z);
      model.group.rotation.y = pose.heading;
      // 上から見下ろすと、屋根で乗っている子が隠れる
      model.roof.visible = !(ride.riding() && town.view.pitch > 0.55);
    },
  });

  return {
    id: "bus",
    bus,
    get every() {
      const { x, z } = bus.pose();
      return ride.riding() || Math.hypot(x - town.leader.position.x, z - town.leader.position.z) < CLOSE_METERS ? 0 : 1 / 15;
    },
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
      return { focus: { x, y: 1.2, z }, distance: Math.max(LOOK_DISTANCE, town.view.distance * 1.6) };
    },
    target: (at) => (live() ? ride.target(at) : null),
    step(dt, { indoors, paused }) {
      if (indoors || paused || !live()) return;
      // ぶつけた相手がバスなら、少し止まる
      if (town.driving?.state.hits?.some(({ target }) => target.kind === "bus")) bus.bump();
      ride.step(dt, bus.update(dt, road(), sightOf(town.camera)));
    },
  };
}
