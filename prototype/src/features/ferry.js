// 山のふもとと海辺の間を往復する渡し船。進み方は bus.ts、乗り降りは line-ride.js をバスと分け合い、通り道は ferry.ts で決める。
import * as THREE from "three";
import { ashore, nearestLanding } from "../boat.ts";
import { Bus } from "../bus.ts";
import { banksNear, ferryRoute, standOf } from "../ferry.ts";
import { createLineRide } from "../line-ride.js";
import { createFerryModel, createStandSign, GUEST_SEATS, SEAT_HEIGHT, SEATS } from "../props/ferry.js";
import { sightOf } from "../sight.ts";
import { forwardOf, leftOf } from "../vehicle.ts";

// 舟を借りる所（features/boat.js の REACH）と重ならない広さ
const REACH = 1.9;
const SHOW_WITHIN = 95;
// これより遠い船は小さく、飛び飛びに進んでも分からない
const CLOSE_METERS = 45;
/** 桟橋の板の上に立つ高さ。 */
const JETTY = 0.12;

export function create(town) {
  const { landings } = town.world;
  if (landings.length < 2) return { id: "ferry" };
  const { line, stops, landingOf } = ferryRoute(landings);
  const ferry = new Bus(line, stops);
  const places = landings.map(standOf);
  const stands = stops.map((stop, k) => ({ ...stop, x: places[landingOf[k]].x, z: places[landingOf[k]].z }));
  const model = createFerryModel(town.scene);
  const signs = places.map((stand, i) => ({
    mesh: createStandSign(landings[i].name, stand.sign, stand.inland * (Math.PI / 2), town.scene), ...stand.sign,
  }));
  const solids = signs.map(({ x, z }) => ({ x, z, r: 0.22 }));
  let time = 0;

  const road = () => ({
    cars: [],
    things: town.features.get("boat")?.circles ?? [],
    get walls() { return banksNear(ferry.pose()); },
  });

  const right = new THREE.Vector3();
  const ride = createLineRide(town, {
    id: "ferry", vehicle: "渡し船", standName: "渡し船のりば", bus: ferry, stands, reach: REACH, road, look: "ears",
    // 帰りにも止まる所を、行き先に2つ並べない
    offered: landings.map((_, i) => i), seats: SEATS, guestSeats: GUEST_SEATS,
    seatOf([left, forward], pose) {
      const f = forwardOf(pose.heading);
      const l = leftOf(pose.heading);
      return new THREE.Vector3(pose.x + f.x * forward + l.x * left, model.group.position.y + SEAT_HEIGHT, pose.z + f.z * forward + l.z * left);
    },
    waitingAt(stop, i, walked) {
      const { from, to } = landings[landingOf[stop]];
      const [dx, dz] = [to.x - from.x, to.z - from.z];
      const length = Math.hypot(dx, dz);
      const along = Math.max(0, length - 1 - walked) / length;
      const side = (i ? -0.42 : 0.42) / length;
      const toward = Math.atan2(dx, dz);
      return { x: from.x + dx * along + dz * side, z: from.z + dz * along - dx * side, y: JETTY, toward, away: toward + Math.PI };
    },
    /** 川の途中で降りても、いちばん近い船着き場の陸へ上がる。 */
    land(riders, stop, pose) {
      const landing = stop === null ? nearestLanding(pose, landings) : landings[landingOf[stop]];
      // 離れた岸へ移るときは、先にそのエリアの物をそろえないと、物の中に立つ
      town.around.visit(landing.from);
      const spots = ashore(landing, riders.length, [...town.obstacles(), ...town.movers(), ...town.cars.flatMap((car) => car.circles)], town.bounds);
      riders.forEach((c, i) => c.getOff(spots[i]));
    },
    place(pose, dt) {
      time += dt;
      const f = forwardOf(pose.heading);
      model.group.position.set(pose.x, 0.05 + Math.sin(time * 1.5) * 0.02, pose.z);
      model.group.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, pose.heading)
        .premultiply(new THREE.Quaternion().setFromAxisAngle(right.set(f.x, 0, f.z), Math.sin(time * 1.1) * 0.015));
      // 上から見下ろすと、屋根で乗っている子が隠れる
      model.roof.visible = !(ride.riding() && town.view.pitch > 0.45);
    },
  });

  return {
    id: "ferry",
    ferry,
    get every() {
      const { x, z } = ferry.pose();
      return ride.riding() || Math.hypot(x - town.leader.position.x, z - town.leader.position.z) < CLOSE_METERS ? 0 : 1 / 15;
    },
    get riding() { return ride.riding(); },
    get aboard() { return ride.riding(); },
    get open() { return ride.open; },
    get box() { return ride.box; },
    close: ride.close,
    get busy() { return ride.busy; },
    /** ほかの舟がよける所。 */
    get circles() { return ferry.circles(); },
    solids,
    moving: [model.group, ...ride.figures],
    get shot() {
      if (!ride.riding()) return null;
      const { x, z } = ferry.pose();
      return { focus: { x, y: 1.1, z }, distance: Math.max(7.5, town.view.distance * 1.6) };
    },
    target(at) {
      const target = town.driving ? null : ride.target(at);
      if (!target || !town.features.get("friends")?.playing) return target;
      return { ...target, use: () => town.say("いまの遊びが終わってから、乗ろう") };
    },
    step(dt, { indoors, paused }) {
      const { x, z } = town.leader.position;
      const near = (p) => Math.hypot(p.x - x, p.z - z) < SHOW_WITHIN;
      for (const sign of signs) sign.mesh.visible = near(sign);
      if (indoors || paused || !dt) return;
      ride.step(dt, ferry.update(dt, road(), sightOf(town.camera)));
      model.group.visible = near(model.group.position);
    },
  };
}
