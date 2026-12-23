// 川の舟。船着き場で借りてこぎ、どの船着き場でも返せる。決まりは boat.ts。
// 乗っている間は行動ボタンがいつでも「おりる」になり、川の途中でも陸へ戻れる。
import * as THREE from "three";
import { ashore, boatCircles, createBoat, dockAt, mooring, nearestLanding, stepBoat } from "../boat.ts";
import { turnToward } from "../movement.ts";
import { boatShape, createBoatModel, SEAT_HEIGHT, SEATS } from "../props/boat.js";
import { place } from "../style.js";
import { isTouchMode } from "../touch.js";
import { forwardOf, leftOf } from "../vehicle.ts";

const REACH = 2.6;
// 視点を手で動かした直後は、カメラを勝手に舟の後ろへ戻さない
const CAMERA_REST_SECONDS = 1.5;
const SHOW_WITHIN = 90;
const STILL = 0.8;

export function create(town) {
  const { landings } = town.world;
  if (!landings.length) return { id: "boat" };
  const { view: look } = town;
  const model = createBoatModel(town.scene);
  model.group.visible = false;
  model.group.rotation.order = "YXZ";
  const shape = boatShape("#7fb7c9");
  /** 船着き場につないだ舟。乗っていくと、そこの1そうが減る。 */
  const moored = landings.map((landing) => {
    const { x, z, heading } = mooring(landing);
    return { landing, mesh: place(shape, town.scene, { x, z, turn: heading }) };
  });

  /** 乗っている間だけある。 */
  let boat = null;
  let from = null;
  let riders = [];
  let stroke = 0;
  let time = 0;
  let lean = 0;

  const howTo = () => (isTouchMode() ? "スティックの上下でこぐ。左右で曲がる" : "W・Sでこぐ。A・Dで曲がる。Spaceでとまる");

  function board(landing) {
    const { x, z, heading } = mooring(landing);
    boat = createBoat({ x, z }, heading);
    from = landing;
    riders = town.together ? [town.leader, ...town.characters.filter((c) => c !== town.leader)] : [town.leader];
    riders.forEach((c) => c.startRiding());
    look.yaw = heading + Math.PI;
    look.target = null;
    town.say(howTo());
  }

  /** 川の途中で降りても、いちばん近い船着き場の陸へ上がる。水の中や、囲いの外には残さない。 */
  function leave() {
    const dock = dockAt(boat, landings);
    const landing = dock ?? nearestLanding(boat, landings);
    // 離れた岸へ移るときは、先にそのエリアの物をそろえないと、物の中に立つ
    town.around.visit(landing.from);
    const spots = ashore(landing, riders.length, [...town.obstacles(), ...town.movers(), ...town.cars.flatMap((car) => car.circles)], town.bounds);
    riders.forEach((c, i) => c.getOff(spots[i]));
    boat = from = null;
    riders = [];
    model.group.visible = false;
    look.target = null;
    town.say(dock ? `${landing.name}に舟を返したよ` : `${landing.name}の船着き場まで送ってもらったよ`);
  }

  function input() {
    const { held } = town;
    if (held.brake || held.jump) return { push: 0, steer: 0, brake: true };
    if (held.stick) return { push: Math.max(-1, Math.min(1, -held.stick.y * 1.4)), steer: -held.stick.x };
    return { push: (held.forward ? 1 : 0) - (held.back ? 1 : 0), steer: (held.left ? 1 : 0) - (held.right ? 1 : 0) };
  }

  const right = new THREE.Vector3();
  const tilt = new THREE.Quaternion();

  function show(dt, { push, steer }) {
    const { x, z, heading } = boat;
    stroke += dt * (push ? 3.4 * Math.sign(push) : 0);
    lean += (steer * -0.09 - lean) * Math.min(1, dt * 4);
    const y = 0.06 + Math.sin(time * 1.7) * 0.025;
    const f = forwardOf(heading);
    const l = leftOf(heading);
    tilt.setFromAxisAngle(right.set(f.x, 0, f.z), lean + Math.sin(time * 1.3) * 0.02);
    model.group.visible = true;
    model.group.position.set(x, y, z);
    model.group.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, heading).premultiply(tilt);
    model.row(stroke);
    riders.forEach((c, i) => {
      const [left, ahead] = SEATS[i];
      c.ride(dt, { x: x + f.x * ahead + l.x * left, y: y + SEAT_HEIGHT, z: z + f.z * ahead + l.z * left }, heading, tilt);
    });
  }

  const off = {
    get label() {
      if (town.features.get("river-play").playing) return "やめておりる";
      return dockAt(boat, landings) ? "舟を返す" : "舟をおりる";
    },
    use: leave,
  };
  const stop = { label: "とめる", use() {} };

  return {
    id: "boat",
    board,
    get boat() { return boat; },
    get riding() { return Boolean(boat); },
    /** こぐのを止めていて、ほぼ進んでいない。 */
    get still() {
      if (!boat) return false;
      const { push, steer } = input();
      return !push && !steer && Math.hypot(boat.vx, boat.vz) < STILL;
    },
    get aboard() { return Boolean(boat); },
    get busy() { return boat ? off : null; },
    get action() { return boat ? stop : null; },
    /** ほかの舟がよける所。 */
    get circles() { return boat ? boatCircles(boat) : []; },
    moving: [model.group],
    /** 夜の灯りを付ける舟。桟橋につないだ分と、乗っている分。 */
    get lanterns() { return [...moored.filter(({ landing }) => landing !== from).map(({ landing }) => mooring(landing)), ...(boat ? [boat] : [])]; },
    get shot() {
      if (!boat) return null;
      return { focus: { x: boat.x, y: 0.9, z: boat.z }, distance: Math.max(6, look.distance * 1.4) };
    },
    target({ x, z, indoors }) {
      if (indoors || boat || town.driving) return null;
      const [gap, landing] = landings.map((o) => [Math.hypot(o.from.x - x, o.from.z - z), o]).sort((a, b) => a[0] - b[0])[0];
      if (gap > REACH) return null;
      return {
        gap, label: "舟に乗る",
        use() {
          if (town.features.get("friends")?.playing) return town.say("いまの遊びが終わってから、乗ろう");
          town.features.get("river-play").show(landing);
        },
      };
    },
    step(dt, { indoors, paused }) {
      const { x, z } = town.leader.position;
      for (const { landing, mesh } of moored) mesh.visible = landing !== from && Math.hypot(landing.to.x - x, landing.to.z - z) < SHOW_WITHIN;
      if (indoors || paused || !dt || !boat) return;
      time += dt;
      // 乗ったあとに呼んだ仲間も、同じ舟に乗る
      if (town.together && riders.length < town.characters.length) {
        const joining = town.characters.filter((c) => !riders.includes(c));
        joining.forEach((c) => c.startRiding());
        riders.push(...joining);
      }
      const command = input();
      stepBoat(boat, command, dt, town.features.get("ferry")?.circles ?? []);
      look.sinceDrag += dt;
      if (look.sinceDrag > CAMERA_REST_SECONDS && command.push > 0) look.yaw = turnToward(look.yaw, boat.heading + Math.PI, dt * 1.6);
      show(dt, command);
    },
  };
}
