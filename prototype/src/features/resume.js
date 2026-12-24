// 依頼の途中で閉じたあと、開き直して「続きから」か「やめる」を選ぶ画面。記録の決まりは resume.ts。
import { placeCamera } from "../camera.js";
import { NIGHT_TIME } from "../daytime.ts";
import { openDrawer } from "../drawer.ts";
import { restorable, RunLog, takeUp, Tracker } from "../resume.ts";
import { createSheet, element } from "../sheet.js";

// 閉じるだけでは選んだことにならないので、「閉じる」は出さない
const STYLE = `
#resume header button { display: none; }
#resume p { margin: 8px 0; }
#resume .stack { display: grid; gap: 8px; margin: 8px 0; }
`;
// 画面を離れた知らせが来ないまま終わっても、残り時間が大きく戻らない間隔
const KEEP_SECONDS = 5;

export function create(town) {
  element("style", STYLE, document.head);
  const sheet = createSheet({ id: "resume", title: "依頼の途中だよ" });
  const name = element("p", "", sheet.body);
  const detail = element("small", "", sheet.body);
  const answers = element("div", "", sheet.body, { className: "stack" });
  element("button", "続きから", answers, { type: "button" }).addEventListener("click", carryOn);
  element("button", "やめる", answers, { type: "button" }).addEventListener("click", giveUp);

  const log = new RunLog(openDrawer(town.storage, "resume"));
  const tracker = new Tracker(log);
  let pending = null;
  let spot = null;
  let since = 0;

  const areaOf = (board) => town.world.areas[town.boards.indexOf(board)].id;
  function find(run) {
    const board = town.boards[town.world.areas.findIndex(({ id }) => id === run.area)];
    const mission = board && restorable(board, run, town.bounds);
    return mission ? { board, mission } : null;
  }

  /** 部屋、空、舞台、バスや舟の上は開き直した町で立てないので、その間は直前の場所を残す。 */
  function place() {
    // 展望台、回転木馬、観覧車の上は、開き直すと立てないので、扉や乗り場の前を残す
    const below = ["tower", "treehouse", "carousel", "works"].map((id) => town.features.get(id)?.ground).find(Boolean);
    if (below) spot = { x: below.x, z: below.z, car: null };
    else if (!spot || !(town.indoors.active || town.flight.flyer || town.concert || ["bus", "tour-bus", "boat", "ferry"].some((id) => town.features.get(id)?.riding))) {
      const { driving } = town;
      const { x, z } = driving ? driving.state : town.leader.position;
      spot = { x, z, car: driving ? { index: town.cars.indexOf(driving), x, z, heading: driving.state.heading } : null };
    }
    return { ...spot, who: town.active, together: town.together };
  }

  function keep() {
    tracker.write(areaOf(tracker.current.board), place());
    since = 0;
  }

  /** 選ぶ前の記録を、何もしていない町の様子で片付けないよう、選んでいる間は触らない。 */
  function leave() {
    if (pending) return;
    tracker.sync(town.board);
    if (tracker.current) keep();
  }
  addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", () => document.hidden && leave());

  function settle() {
    pending = null;
    sheet.hide();
  }

  /** 車に乗っていた依頼は、車をそばに置いて、降りたところから始める。 */
  function bringCar({ index, x, z, heading }) {
    // 代わってもらった車は開き直すと無いので、停めてある車で代える
    const car = town.cars[index] ?? town.cars[0];
    Object.assign(car.state, { x, z, heading, speed: 0, steer: 0 });
    car.place();
    town.crew.getIn(car);
    town.crew.getOff();
  }

  function carryOn() {
    // ほかのタブで先に終えたかもしれないので、選んだ時点の記録を読み直す
    const run = log.read();
    const found = run?.id === pending.id && find(run);
    settle();
    if (!found) return town.say("この依頼は、もう続けられないよ");
    const { board, mission } = found;
    if (mission.night) {
      town.clock.set(NIGHT_TIME);
      town.boards.forEach((b) => b.setNight(true));
    }
    town.select(run.who);
    if (town.together !== run.together) town.toggleTogether();
    const { position } = town.leader;
    position.set(run.x, 0, run.z);
    if (run.together) town.characters.filter((c) => c !== town.leader).forEach((c) => c.position.copy(position));
    town.around.visit(position);
    if (run.car) bringCar(run.car);
    town.around.board = board;
    takeUp(board, mission, run);
    tracker.adopt(board, run);
    town.view.target = null;
    town.say(`「${mission.title}」を続けるよ`);
  }

  function giveUp() {
    const { id, title } = pending;
    log.end(id);
    settle();
    town.say(`「${title}」をやめたよ`);
  }

  const run = log.read();
  const found = run && find(run);
  if (found) {
    pending = run;
    name.textContent = `「${run.title}」`;
    const time = run.timeLeft === null ? "" : `残り${Math.ceil(run.timeLeft)}秒。`;
    detail.textContent = `${time}${found.mission.stages[run.stage].play ? "この段階の始めから" : "さっきの続きから"}遊べるよ`;
    sheet.show();
    // 町を止めている間はカメラも動かないので、ここで一度だけ操作中の子へ向ける
    const { x, z } = town.leader.position;
    placeCamera(town.camera, town.view, { x, y: 0.75, z }, town.view.distance, 0);
  } else if (run) log.end(run.id);

  return {
    id: "resume",
    /** 「続きから」か「やめる」を選ぶまで true。起動直後にほかの画面を重ねないために見る。 */
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close() {},
    step(dt, { paused }) {
      if (pending) return;
      const changed = tracker.sync(town.board);
      if (!tracker.current) return;
      place();
      if (!paused) since += dt;
      if (changed || since >= KEEP_SECONDS) keep();
    },
  };
}
