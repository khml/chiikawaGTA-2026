// 山のそりと、ジャンプ台の記録。小屋で借りて、すべって、返す。決まりは areas/mountain/sled.ts。
// 借りている間は行動ボタンがいつでも「おりる」になるので、どこにいても行き止まりにならない。
import * as THREE from "three";
import { createSledView } from "../areas/mountain/sled-view.js";
import {
  COUNTER, COURSES, createSled, headingTo, HUT, JUMP_NAMES, JumpMeter, SLED_LIMIT, SledBook, sledHeight, stepSled, TUMBLE_SECONDS,
} from "../areas/mountain/sled.ts";
import { openDrawer } from "../drawer.ts";
import { rampsIn } from "../loose.ts";
import { resolvePosition, square, turnToward } from "../movement.ts";
import { createSheet, element } from "../sheet.js";
import { gradeAlong, groundAt } from "../terrain.ts";
import { finely } from "../ticks.ts";
import { isTouchMode } from "../touch.js";

const STYLE = `
#sled p { margin: 8px 0 4px; }
#sled .stack { display: grid; gap: 6px; margin: 8px 0; }
#sled .stack button { min-height: 44px; }
`;
const COUNTER_REACH = 1.4;
const RETURN_REACH = 2.8;
// 視点を手で動かした直後は、カメラを勝手にそりの後ろへ戻さない
const CAMERA_REST_SECONDS = 1.5;
const SEAT = 0.14;
// 座る子の体の半分より、少し大きく空ける
const STAND = 0.4;

const meters = (length) => (length ? `${length.toFixed(1)}m` : "まだ");
const seconds = (time) => (time ? `${time.toFixed(1)}秒` : "まだ");

export function create(town) {
  const index = town.world.areas.findIndex((area) => area.id === "mountain");
  if (index < 0) return { id: "sled" };
  const { center, local } = town.world.areas[index];
  const world = ({ x, z }) => ({ x: center.x + x, z: center.z + z });
  const counter = world(COUNTER);
  const home = world(local.reserved.sledReturn);
  const hut = { ...world(HUT), r: HUT.r, kind: "hut" };
  const ramps = rampsIn(town.world.areas[index]);
  const bounds = [square(SLED_LIMIT, center)];
  const book = new SledBook(openDrawer(town.storage, "sled"));
  const jumps = new JumpMeter(ramps);
  const view = createSledView(town.scene, center);
  town.views[index].whenBuilt(view.buildStill);
  const { camera, view: look } = town;

  /** 借りている間だけある。 */
  let sled = null;
  let rider = null;
  let lean = 0;
  let time = 0;

  element("style", STYLE, document.head);
  const sheet = createSheet({ id: "sled", title: "そり小屋" });

  function howTo() {
    return isTouchMode()
      ? "スティックを左右で曲がる。上でこぐ。下かブレーキで止まる"
      : "A・Dで曲がる。Wでこぐ。SかSpaceで止まる";
  }

  /** 乗る所と向き。 */
  function mount(at, heading) {
    rider = town.leader;
    sled = createSled(at, heading);
    rider.startRiding();
    lean = 0;
    look.yaw = heading + Math.PI;
    look.target = null;
    town.say(howTo());
  }

  /** そりは小屋へ戻し、乗っていた子はそばに立つ。お金も物も減らない。 */
  function leave() {
    const returned = Math.hypot(sled.x - home.x, sled.z - home.z) < RETURN_REACH;
    const side = { x: sled.x + Math.cos(sled.heading) * 0.8, z: sled.z - Math.sin(sled.heading) * 0.8 };
    rider.getOff(resolvePosition(side, town.obstacles().filter((o) => o.kind !== "sled"), bounds, STAND));
    sled = rider = null;
    view.ride.visible = false;
    view.spray(false);
    // 残すと、次の刻みで出発点へ乗せ直してしまう
    const quit = town.board.play?.course ? town.board.cancel() : null;
    if (quit) return town.hud.announce(quit);
    town.say(returned ? "そりを返したよ" : "そりは小屋へ戻しておくね");
  }

  function borrow(course) {
    sheet.hide();
    if (course) {
      // 乗せるのは、依頼が始まった次の刻み
      town.board.requested = town.board.own.find((m) => m.title.endsWith(COURSES[course].name));
      return;
    }
    mount(world(COURSES.easy.points[0]), headingTo(COURSES.easy.points[0], COURSES.easy.points[1]));
  }

  function openSheet() {
    sheet.body.replaceChildren();
    element("p", "そりは、ただで借りられるよ。ふもとの返却所で返してね", sheet.body);
    const actions = element("div", "", sheet.body, { className: "stack" });
    const button = (text, course) => element("button", text, actions, { type: "button" }).addEventListener("click", () => borrow(course));
    button("自由にすべる", null);
    for (const [id, { name, reward }] of Object.entries(COURSES)) button(`${name}で競う（${reward}円）`, id);
    for (const [id, { name }] of Object.entries(COURSES)) element("p", `${name}のいちばん：${seconds(book.records.times[id])}`, sheet.body);
    element("p", "ジャンプ台のいちばん", sheet.body);
    JUMP_NAMES.forEach((name, i) => element("p", `${name}　車 ${meters(book.records.jumps.car[i])}／そり ${meters(book.records.jumps.sled[i])}`, sheet.body));
    sheet.show();
  }

  function jumped(kind, { jump, length }) {
    const best = book.jumped(kind, jump, length);
    town.say(`${JUMP_NAMES[jump]}で ${meters(length)}！ ${best ? "新記録" : `いちばんは${meters(book.records.jumps[kind][jump])}`}`);
  }

  /** 時間を競う依頼が始まったら（開き直して続けるときも）、出発点で乗せる。 */
  function follow(play) {
    if (!play.course) return;
    if (!sled) {
      // 開き直して続けるときは、借りる前とは別の子が操作中のこともあるので、そのときの子を乗せる
      const [from, to] = COURSES[play.course].points;
      mount(world(from), headingTo(from, to));
      town.around.visit(town.leader.position);
    }
    play.riding = true;
    play.goal ??= (taken) => (book.timed(play.course, taken) ? `（${seconds(taken)}、新記録！）` : `（${seconds(taken)}）`);
  }

  function input() {
    const { held } = town;
    const stick = held.stick ?? { x: 0, y: 0 };
    return {
      steer: held.stick ? -stick.x : (held.left ? 1 : 0) - (held.right ? 1 : 0),
      push: Boolean(held.forward) || stick.y < -0.35,
      brake: Boolean(held.back || held.brake || held.jump) || stick.y > 0.6,
    };
  }

  const right = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const tilt = new THREE.Quaternion();
  const roll = new THREE.Quaternion();

  function show(dt, steer) {
    const height = sledHeight(sled, ramps);
    const [sin, cos] = [Math.sin(sled.heading), Math.cos(sled.heading)];
    const grade = sled.air ? 0 : gradeAlong(sled.x, sled.z, sin, cos, 0.6);
    lean += (steer * Math.min(1, sled.speed / 4) * 0.28 - lean) * Math.min(1, dt * 8);
    // 転んだら横へころんと倒れて、起き上がる
    const fallen = sled.down ? Math.sin((sled.down / TUMBLE_SECONDS) * Math.PI) * 1.3 : 0;
    tilt.setFromAxisAngle(right.set(cos, 0, -sin), -Math.atan(grade));
    tilt.premultiply(roll.setFromAxisAngle(forward.set(sin, 0, cos), lean + fallen));
    view.ride.visible = true;
    view.ride.position.set(sled.x, height, sled.z);
    view.ride.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, sled.heading).premultiply(tilt);
    rider.ride(dt, { x: sled.x, y: height + SEAT, z: sled.z }, sled.heading, tilt);
    const winter = town.features.get("weather")?.season === "winter";
    view.spray(!sled.air && sled.speed > 3, view.ride.position, sled.heading, time, winter ? "#ffffff" : "#9fcf72");
  }

  function stepRide(dt) {
    const command = input();
    const around = {
      obstacles: town.obstacles().filter((o) => o.kind !== "sled"),
      movers: [...town.movers(), ...town.cars.flatMap((car) => car.circles)],
      bounds, ramps,
    };
    let event = null;
    finely(dt, (part) => (event = stepSled(sled, command, part, around) ?? event));
    if (event?.type === "jump") jumped("sled", event);
    if (event?.type === "tumble") town.say("ころん！ すぐ起き上がるよ");
    look.sinceDrag += dt;
    if (look.sinceDrag > CAMERA_REST_SECONDS && sled.speed > 0.5) look.yaw = turnToward(look.yaw, sled.heading + Math.PI, dt * 2.5);
    show(dt, command.steer);
  }

  /** 運転中の車が、台から跳んだ長さ。車輪が地面に触れているかは、物理の車体に聞く。 */
  function stepCarJump(dt) {
    const { driving } = town;
    const body = driving && town.features.get("loose")?.bodies.get(driving);
    if (!body) return jumps.reset();
    const landed = jumps.update(dt, driving.state, body.grounded && !body.tumbling);
    if (landed) jumped("car", landed);
  }

  const off = {
    get label() {
      if (Math.hypot(sled.x - home.x, sled.z - home.z) < RETURN_REACH) return "そりを返す";
      return town.board.play?.course ? "やめておりる" : "そりをおりる";
    },
    use: () => leave(),
  };
  const brake = { label: "ブレーキ", use() {} };

  return {
    id: "sled",
    book,
    ramps,
    get sled() { return sled; },
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close: sheet.hide,
    get busy() { return sled ? off : null; },
    get action() { return sled ? brake : null; },
    /** 乗っている間は、歩いて入る依頼の光に触れない。時間を競う依頼の旗には触れる。 */
    get aboard() { return Boolean(sled) && !town.board.play?.course; },
    // solids に足すと、乗っている子が自分のそりに押される
    get vehicles() { return sled ? [{ x: sled.x, z: sled.z, r: 0.5, kind: "sled" }] : []; },
    solids: [hut],
    moving: [view.ride],
    get shot() {
      if (!sled) return null;
      return { focus: { x: sled.x, y: groundAt(sled.x, sled.z) + 0.8, z: sled.z }, distance: look.distance * 1.3 };
    },
    target({ x, z, indoors }) {
      if (indoors || sled || town.driving) return null;
      const gap = Math.hypot(x - counter.x, z - counter.z);
      if (gap > COUNTER_REACH) return null;
      return {
        gap, label: "そりを借りる",
        use() {
          if (town.board.active || town.features.get("friends")?.playing) return town.say("いまの依頼や遊びが終わってから、借りよう");
          openSheet();
        },
      };
    },
    step(dt, { indoors, paused }) {
      // 小屋は山の近くにいるときだけ描く
      view.still.visible = town.near.includes(town.views[index]);
      if (indoors || paused || !dt) return;
      time += dt;
      const play = town.board.active ? town.board.play : null;
      if (play) follow(play);
      if (sled) stepRide(dt);
      else stepCarJump(dt);
    },
  };
}
