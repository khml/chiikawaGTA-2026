// 野原の牧場、花の迷路、風車を、町の操作へつなぐ。決まりは areas/field の ranch.ts、maze.ts、wind.ts。
import { createFlock } from "../areas/field/attractions-view.js";
import { insideMaze, MazeBook, MazeRun } from "../areas/field/maze.ts";
import { ANIMALS, Ranch } from "../areas/field/ranch.ts";
import { MAZE, PEN, penThings } from "../areas/field/wide-plan.ts";
import { Windmill } from "../areas/field/wind.ts";
import { openDrawer } from "../drawer.ts";
import { BODY_RADIUS } from "../movement.ts";
import { element } from "../sheet.js";

// これより遠くの動物は見えないので、動かさない
const SEEN_METERS = 60;

const seconds = (time) => `${time.toFixed(1)}秒`;

/**
 * place は置く場所。center はエリアの中心（世界の座標）、parent はエリアの中心を原点にした描画の親、
 * sails は風車の羽を返す関数。垣根と柵の当たり判定は、エリアの solids に入れておく。
 */
export function create(town, { center, parent, sails = () => [] }) {
  const local = ({ x, z }) => ({ x: x - center.x, z: z - center.z });
  const ranch = new Ranch(PEN, penThings());
  const flock = createFlock(parent, ranch);
  const run = new MazeRun(MAZE);
  const book = new MazeBook(openDrawer(town.storage, "maze"));
  const windmill = new Windmill();
  element("style", "#maze-status { left: 50%; top: 16px; transform: translateX(-50%); padding: 4px 12px; font-weight: 700; white-space: nowrap; pointer-events: none; }"
    + " body.touch #maze-status { top: calc(var(--t) + 96px); font-size: 12px; }"
    + " @media (orientation: landscape) { body.touch #maze-status { top: calc(var(--t) + 46px); } }"
    + " #maze-status[hidden], body.reading #maze-status { display: none; }", document.head);
  const status = element("div", "", document.body, { id: "maze-status", className: "panel", hidden: true });

  const walking = () => !town.driving && !town.leader.flying;
  const away = () => Math.hypot(town.leader.position.x - center.x, town.leader.position.z - center.z) > SEEN_METERS;
  let runner = null;

  /** 手の届く動物への行動。reaction は Ranch の pet か feed。 */
  function touch(at, label, reaction, words) {
    if (!walking()) return null;
    const near = ranch.nearest(local(at));
    if (!near) return null;
    const { name } = ANIMALS[near.index];
    return {
      gap: near.gap,
      label,
      use(repeated) {
        if (repeated || !ranch[reaction](near.index)) return;
        town.listener.emit("pick");
        town.say(words(name));
      },
    };
  }

  const leaveMaze = {
    label: "外へ出る",
    use(repeated) {
      if (repeated) return;
      const { outside, heading } = MAZE.entrance;
      town.leader.position.set(outside.x + center.x, 0, outside.z + center.z);
      town.leader.object.rotation.y = heading;
      run.quit();
      status.hidden = true;
    },
  };

  function stepMaze(dt) {
    // 途中で操作する子を替えたら、前の子の時間は引き継がない
    if (runner !== town.leader) run.quit();
    runner = town.leader;
    const event = run.update(dt, walking() ? local(runner.position) : null);
    if (event?.type === "start") town.say(book.best === null ? "花の迷路！ 出口をめざそう" : `花の迷路！ いちばんは${seconds(book.best)}`);
    if (event?.type === "finish") {
      const record = book.finished(event.seconds);
      town.listener.emit("pick");
      town.say(`ゴール！ ${seconds(event.seconds)}${record ? "（新記録）" : ""}`);
    }
    status.hidden = !run.running;
    if (run.running) status.textContent = `迷路 ${seconds(run.seconds)}`;
  }

  function stepRanch(dt) {
    const { leader } = town;
    const visitor = walking() ? { ...local(leader.position), speed: leader.speed } : null;
    const others = [
      ...town.characters.filter((c) => c !== leader && c.object.visible && !c.riding && !c.flying).map((c) => ({ ...local(c.position), r: BODY_RADIUS })),
      ...town.movers().map((o) => ({ ...local(o), r: o.r })),
    ];
    ranch.update(dt, visitor, others);
    flock.update();
  }

  return {
    id: "field-play",
    book,
    ranch,
    run,
    windmill,
    get every() { return away() ? 1 / 15 : 0; },
    target(at) {
      return at.indoors ? null : touch(at, "なでる", "pet", (name) => `${name}がうれしそう！`);
    },
    get action() {
      if (town.indoors.active || !walking()) return null;
      if (insideMaze(MAZE, local(town.leader.position))) return leaveMaze;
      return touch(town.leader.position, "草をあげる", "feed", (name) => `${name}がもぐもぐ食べてる`);
    },
    step(dt, { indoors, paused }) {
      if (indoors || paused) return;
      windmill.update(dt, town.features.get("weather")?.weather);
      for (const sail of sails()) sail.rotation.z = windmill.angle;
      stepMaze(dt);
      if (!away()) stepRanch(dt);
    },
  };
}
