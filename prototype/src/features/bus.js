// 草原を1周するバス。停留所で乗り降りし、行き先まで早送りもできる。進み方の決まりは bus.ts。
import * as THREE from "three";
import { createBusModel, FLOOR, PASSENGER_SEATS, SEATS } from "../areas/meadow/bus-view.js";
import { BUS_ROUTE, stopSolids } from "../areas/meadow/bus.js";
import { alightSpots, besideStop, Bus, createPassengers, loopLine, stepPassengers, stopLines } from "../bus.ts";
import { createSheet, element } from "../sheet.js";
import { sightOf } from "../sight.ts";
import { VillagerView } from "../villager-view.js";
import { VILLAGER_LOOKS } from "../villagers.ts";
import { forwardOf, leftOf } from "../vehicle.ts";

const STYLE = `
#bus p { margin: 6px 0; }
#bus .stack { display: grid; gap: 6px; margin: 8px 0; }
`;
// 停留所の印の上に立っていなくても、長いすや標識のそばなら乗れる
const REACH = 2.4;
// これだけ道の途中で止まったら、停留所でなくても降りられる
const STRANDED = 6;
const HOP_SECONDS = 0.6;
const LOOK_DISTANCE = 7.5;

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

  /** 一緒に乗っている子。 */
  let riders = [];
  /** 次の停留所で降りる。 */
  let leaving = false;
  let night = 0;

  const riding = () => riders.length > 0;
  /** 町の車が動いていない間は、バスも止める。 */
  const live = () => town.near.includes(view);

  const passengers = createPassengers(stops.length);
  const look = VILLAGER_LOOKS.indexOf("plain");
  const guests = passengers.map(() => {
    const state = { x: 0, z: 0, heading: 0, moving: false, height: 0, lift: 0, greeting: 0, talking: false };
    const figure = new VillagerView(state, town.villagerModels[look], 0, []);
    town.scene.add(figure.object);
    return { state, figure, was: "waiting", hop: 1, from: null };
  });

  /** @param {number[]} seat @param {import("../vehicle.ts").Pose} pose */
  const seatOf = ([left, forward], pose) => {
    const f = forwardOf(pose.heading);
    const l = leftOf(pose.heading);
    return new THREE.Vector3(pose.x + f.x * forward + l.x * left, FLOOR, pose.z + f.z * forward + l.z * left);
  };

  /** 待つ、乗っている、降りて歩く、の場所へ住人を置く。乗り降りは、ひと跳びでつなぐ。 */
  function showGuest(i, dt, pose) {
    const passenger = passengers[i];
    const guest = guests[i];
    const { state, figure } = guest;
    if (guest.was !== passenger.state) {
      guest.from = { x: state.x, y: state.lift, z: state.z };
      guest.hop = passenger.state === "waiting" ? 1 : 0;
      guest.was = passenger.state;
    }
    guest.hop = Math.min(1, guest.hop + dt / HOP_SECONDS);
    const stop = stops[passenger.stop];
    let goal;
    if (passenger.state === "riding") {
      const seat = seatOf(PASSENGER_SEATS[i], pose);
      goal = { x: seat.x, y: FLOOR, z: seat.z, heading: pose.heading };
    } else {
      // 降りた住人は、道に沿って歩いていく。道と反対へ歩くと、建物の場所へ入る
      const walked = passenger.state === "leaving" ? Math.min(3, (5 - passenger.left) * 0.8) : 0;
      const spot = besideStop(stop, -1.8 - i * 0.6 - walked, -0.1);
      const toRoad = stop.heading + Math.PI / 2;
      goal = { ...spot, y: 0, heading: passenger.state === "leaving" ? stop.heading + Math.PI : toRoad };
    }
    const t = guest.hop;
    const from = guest.from ?? goal;
    state.x = from.x + (goal.x - from.x) * t;
    state.z = from.z + (goal.z - from.z) * t;
    state.lift = from.y + (goal.y - from.y) * t + Math.sin(Math.PI * t) * 0.5;
    state.heading = goal.heading;
    state.moving = passenger.state === "leaving" && t === 1;
    figure.update(dt, night);
  }

  function show(dt) {
    const pose = bus.pose();
    model.group.position.set(pose.x, 0, pose.z);
    model.group.rotation.y = pose.heading;
    // 上から見下ろすと、屋根で乗っている子が隠れる
    model.roof.visible = !(riding() && town.view.pitch > 0.55);
    guests.forEach((_, i) => showGuest(i, dt, pose));
    riders.forEach((c, i) => c.ride(dt, seatOf(SEATS[i], pose), pose.heading));
  }

  function board() {
    riders = town.together ? [town.leader, ...town.characters.filter((c) => c !== town.leader)] : [town.leader];
    riders.forEach((c) => c.startRiding());
    leaving = false;
    town.say(`次は ${stops[bus.next].name}`);
  }

  /** stop を渡すと、その停留所の前に降りる。 */
  function alight(stop, pose = bus.pose()) {
    const spots = alightSpots(bus, pose, stop === null ? null : stops[stop], riders.length, {
      walls: town.obstacles().filter((o) => o.kind !== "bus"),
      others: [...town.cars.flatMap((car) => car.circles), ...town.movers(), ...town.crew.walkers],
      bounds: town.bounds,
    });
    riders.forEach((c, i) => c.getOff(spots[i]));
    riders = [];
    leaving = false;
    if (stop !== null) lookFromSide(stops[stop].heading);
  }

  /** 道の側にカメラがあると、止まっているバスが降りた子を隠すので、そのときだけ停留所の外側へ回す。 */
  function lookFromSide(heading) {
    const left = leftOf(heading);
    const outside = Math.atan2(-left.x, -left.z);
    if (Math.cos(town.view.yaw - outside) < 0.3) town.view.yaw = outside + 0.6;
  }

  function fastForward(stop) {
    if (town.board.active) return town.say("依頼の間は早送りできないよ");
    sheet.hide();
    if (!riding()) board();
    const arrived = bus.warp(stop, road());
    alight(stop, arrived ? bus.pose() : bus.pose(bus.marks[stop]));
    town.around.visit(town.leader.position);
    town.view.target = null;
    town.say(`早送りで ${stops[stop].name} に着いたよ`);
    show(0);
  }

  element("style", STYLE, document.head);
  const sheet = createSheet({ id: "bus", title: "バス" });
  const status = element("p", "", sheet.body);
  const actions = element("div", "", sheet.body, { className: "stack" });
  const note = element("small", "", sheet.body);
  const button = (text, use) => element("button", text, actions, { type: "button" }).addEventListener("click", use);

  /** here は、待っている停留所の番号。乗っている間は null。 */
  function openSheet(here) {
    actions.replaceChildren();
    if (here === null) {
      status.textContent = `次は ${stops[bus.next].name}`;
      button(leaving ? "降りるのをやめる" : `次の${stops[bus.next].name}で降りる`, () => {
        leaving = !leaving;
        sheet.hide();
      });
    } else {
      status.textContent = `バスは あと約${Math.ceil(bus.eta(here))}秒で来るよ`;
    }
    for (const [i, stop] of stops.entries()) {
      if (i !== here) button(`${stop.name}まで早送り`, () => fastForward(i));
    }
    const busy = town.board.active;
    note.textContent = busy ? "依頼の間は早送りできないよ" : "";
    for (const item of [...actions.children].slice(here === null ? 1 : 0)) /** @type {HTMLButtonElement} */ (item).disabled = busy;
    sheet.show(here === null ? "バス" : `バス停：${stops[here].name}`);
  }

  const busy = {
    get label() {
      if (bus.at !== null) return `降りる（${stops[bus.at].name}）`;
      if (bus.stalled > STRANDED) return "ここで降りる";
      return leaving ? `次の${stops[bus.next].name}で降りる` : `次は${stops[bus.next].name}（行き先）`;
    },
    use() {
      if (bus.at !== null) alight(bus.at);
      else if (bus.stalled > STRANDED) alight(null);
      else openSheet(null);
    },
  };

  return {
    id: "bus",
    bus,
    get riding() { return riding(); },
    get aboard() { return riding(); },
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close: sheet.hide,
    get busy() { return riding() ? busy : null; },
    get vehicles() { return vehicles(); },
    get solids() { return [...vehicles(), ...signs]; },
    moving: [model.group, ...guests.map(({ figure }) => figure.object)],
    get shot() {
      if (!riding()) return null;
      const { x, z } = bus.pose();
      return { focus: { x, y: 1.2, z }, distance: Math.max(LOOK_DISTANCE, town.view.distance * 1.6) };
    },
    target(at) {
      if (at.indoors || riding() || !live()) return null;
      const [gap, i] = stops.map((stop, k) => [Math.hypot(stop.x - at.x, stop.z - at.z), k]).sort((a, b) => a[0] - b[0])[0];
      if (gap > REACH) return null;
      if (bus.at === i) return { gap, label: "バスに乗る", use: board };
      return { gap, label: `バス停（あと${Math.ceil(bus.eta(i))}秒）`, use: () => openSheet(i) };
    },
    step(dt, { indoors, paused }) {
      if (indoors || paused || !live()) return;
      night = town.night;
      // ぶつけた相手がバスなら、少し止まる
      if (town.driving?.state.hits?.some(({ target }) => target.kind === "bus")) bus.bump();
      const seen = sightOf(town.camera);
      const event = bus.update(dt, road(), seen);
      stepPassengers(passengers, dt, event === "arrived" ? bus.at : null, stops.length);
      if (riding()) {
        // 乗ったあとに呼ばれた仲間も、同じバスに乗る
        if (town.together && riders.length < town.characters.length) {
          const joining = town.characters.filter((c) => !riders.includes(c));
          joining.forEach((c) => c.startRiding());
          riders.push(...joining);
        }
        if (event === "arrived" && leaving) {
          town.say(`${stops[bus.at].name} で降りたよ`);
          alight(bus.at);
        } else if (event === "arrived") town.say(`${stops[bus.at].name} に着いたよ`);
        else if (event === "departed") town.say(`次は ${stops[bus.next].name}`);
        else if (event === "skipped") town.view.target = null;
      }
      // 住人は骨で動く形なので、遠くでは描かない
      const near = Math.hypot(model.group.position.x - town.leader.position.x, model.group.position.z - town.leader.position.z) < 45;
      guests.forEach(({ figure }) => (figure.object.visible = near));
      show(dt);
    },
  };
}
