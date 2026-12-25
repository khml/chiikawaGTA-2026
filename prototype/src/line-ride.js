// 決まった線を回る乗り物（バス、渡し船）の、待つ、乗る、降りる、早送りと、住人の乗り降り。進み方は bus.ts。
import { createPassengers, stepPassengers } from "./bus.ts";
import { createSheet, element } from "./sheet.js";
import { VillagerView } from "./villager-view.js";
import { VILLAGER_LOOKS } from "./villagers.ts";

// これだけ途中で止まったら、停留所でなくても降りられる
const STRANDED = 6;
const HOP_SECONDS = 0.6;
const SHOW_WITHIN = 45;

/**
 * @param {any} town
 * @param {{
 *   id: string, vehicle: string, standName: string, bus: import("./bus.ts").Bus, stands: import("./bus.ts").Stop[], reach: number,
 *   road: () => import("./bus.ts").Road, offered: number[], look: string,
 *   seats: number[][], guestSeats: number[][], seatOf: (seat: number[], pose: import("./vehicle.ts").Pose) => import("three").Vector3,
 *   waitingAt: (stop: number, i: number, walked: number) => { x: number, z: number, y?: number, toward: number, away: number },
 *   land: (riders: any[], stop: number | null, pose: import("./vehicle.ts").Pose) => void,
 *   place: (pose: import("./vehicle.ts").Pose, dt: number) => void,
 * }} parts
 * stands は、人が待つ所。offered は、行き先として並べる停留所の番号。
 */
export function createLineRide(town, { id, vehicle, standName, bus, stands, reach, road, offered, look, seats, guestSeats, seatOf, waitingAt, land, place }) {
  /** 一緒に乗っている子。 */
  let riders = [];
  /** 次の停留所で降りる。 */
  let leaving = false;
  const riding = () => riders.length > 0;
  const nextName = () => stands[bus.next].name;

  const passengers = createPassengers(stands.length);
  const guests = passengers.map(() => {
    const state = { x: 0, z: 0, heading: 0, moving: false, height: 0, lift: 0, greeting: 0, talking: false };
    const figure = new VillagerView(state, town.villagerModels[VILLAGER_LOOKS.indexOf(look)], 0, []);
    town.scene.add(figure.object);
    return { state, figure, was: "waiting", hop: 1, from: null };
  });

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
    let goal;
    if (passenger.state === "riding") {
      const seat = seatOf(guestSeats[i], pose);
      goal = { x: seat.x, y: seat.y, z: seat.z, heading: pose.heading };
    } else {
      const walked = passenger.state === "leaving" ? Math.min(3, (5 - passenger.left) * 0.8) : 0;
      const { x, z, y = 0, toward, away } = waitingAt(passenger.stop, i, walked);
      goal = { x, y, z, heading: passenger.state === "leaving" ? away : toward };
    }
    const t = guest.hop;
    const from = guest.from ?? goal;
    state.x = from.x + (goal.x - from.x) * t;
    state.z = from.z + (goal.z - from.z) * t;
    state.lift = from.y + (goal.y - from.y) * t + Math.sin(Math.PI * t) * 0.5;
    state.heading = goal.heading;
    state.moving = passenger.state === "leaving" && t === 1;
    figure.update(dt, town.night);
  }

  function show(dt) {
    const pose = bus.pose();
    place(pose, dt);
    guests.forEach((_, i) => showGuest(i, dt, pose));
    riders.forEach((c, i) => c.ride(dt, seatOf(seats[i], pose), pose.heading));
  }

  function board() {
    riders = town.together ? [town.leader, ...town.characters.filter((c) => c !== town.leader)] : [town.leader];
    riders.forEach((c) => c.startRiding());
    leaving = false;
    town.say(`次は ${nextName()}`);
  }

  /** stop を渡すと、その停留所の前に降りる。 */
  function alight(stop, pose = bus.pose()) {
    land(riders, stop, pose);
    riders = [];
    leaving = false;
  }

  function fastForward(stop) {
    if (town.board.active) return town.say("依頼の間は早送りできないよ");
    sheet.hide();
    if (!riding()) board();
    const arrived = bus.warp(stop, road());
    alight(stop, arrived ? bus.pose() : bus.pose(bus.marks[stop]));
    town.around.visit(town.leader.position);
    town.view.target = null;
    town.say(`早送りで ${stands[stop].name} に着いたよ`);
    show(0);
  }

  const sheet = createSheet({ id, title: vehicle });
  element("style", `#${id} p { margin: 6px 0; } #${id} .stack { display: grid; gap: 6px; margin: 8px 0; }`, document.head);
  const status = element("p", "", sheet.body);
  const actions = element("div", "", sheet.body, { className: "stack" });
  const note = element("small", "", sheet.body);
  const button = (text, use) => element("button", text, actions, { type: "button" }).addEventListener("click", use);

  /** here は、待っている停留所の番号。乗っている間は null。 */
  function openSheet(here) {
    actions.replaceChildren();
    if (here === null) {
      status.textContent = `次は ${nextName()}`;
      button(leaving ? "降りるのをやめる" : `次の${nextName()}で降りる`, () => {
        leaving = !leaving;
        sheet.hide();
      });
    } else {
      status.textContent = `${vehicle}は あと約${Math.ceil(bus.eta(here))}秒で来るよ`;
    }
    for (const stop of offered) {
      if (here === null || stands[stop].name !== stands[here].name) button(`${stands[stop].name}まで早送り`, () => fastForward(stop));
    }
    const busy = town.board.active;
    note.textContent = busy ? "依頼の間は早送りできないよ" : "";
    for (const item of [...actions.children].slice(here === null ? 1 : 0)) /** @type {HTMLButtonElement} */ (item).disabled = busy;
    sheet.show(here === null ? vehicle : `${standName}：${stands[here].name}`);
  }

  const busy = {
    get label() {
      if (bus.at !== null) return `降りる（${stands[bus.at].name}）`;
      if (bus.stalled > STRANDED) return "ここで降りる";
      return leaving ? `次の${nextName()}で降りる` : `次は${nextName()}（行き先）`;
    },
    use() {
      if (bus.at !== null) alight(bus.at);
      else if (bus.stalled > STRANDED) alight(null);
      else openSheet(null);
    },
  };

  return {
    show,
    riding,
    figures: guests.map(({ figure }) => figure.object),
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close: sheet.hide,
    get busy() { return riding() ? busy : null; },
    target(at) {
      if (at.indoors || riding()) return null;
      // 行きと帰りで同じ所に止まる乗り物は、先に来るほうを案内する
      const [gap, i] = stands.map((stop, k) => [Math.hypot(stop.x - at.x, stop.z - at.z), k])
        .sort((a, b) => a[0] - b[0] || bus.eta(a[1]) - bus.eta(b[1]))[0];
      if (gap > reach) return null;
      if (bus.at === i) return { gap, label: `${vehicle}に乗る`, use: board };
      return { gap, label: `${standName}（あと${Math.ceil(bus.eta(i))}秒）`, use: () => openSheet(i) };
    },
    /** event は、いま乗り物に起きたこと（bus.ts の update）。 */
    step(dt, event) {
      stepPassengers(passengers, dt, event === "arrived" ? bus.at : null, stands.length);
      if (riding()) {
        // 乗ったあとに呼ばれた仲間も、同じ乗り物に乗る
        if (town.together && riders.length < town.characters.length) {
          const joining = town.characters.filter((c) => !riders.includes(c));
          joining.forEach((c) => c.startRiding());
          riders.push(...joining);
        }
        if (event === "arrived" && leaving) {
          town.say(`${stands[bus.at].name} で降りたよ`);
          alight(bus.at);
        } else if (event === "arrived") town.say(`${stands[bus.at].name} に着いたよ`);
        else if (event === "departed") town.say(`次は ${nextName()}`);
        else if (event === "skipped") town.view.target = null;
      }
      // 住人は骨で動く形なので、遠くでは描かない
      const { x, z } = town.leader.position;
      guests.forEach(({ figure, state }) => (figure.object.visible = Math.hypot(state.x - x, state.z - z) < SHOW_WITHIN));
      show(dt);
    },
  };
}
