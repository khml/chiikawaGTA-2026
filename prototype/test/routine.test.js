import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { CYCLE_SECONDS, NIGHT_TIME } from "../src/daytime.ts";
import { MissionBoard } from "../src/missions.ts";
import { DETOUR, KEEPING, PLAN, READING, Routine, settle, SLOTS, slotSeconds, SNACKS, Stroll, TOUR, WALK_SPEED, WATERSIDE, walkVia } from "../src/routine.ts";
import { districtOf } from "../src/areas/meadow/outskirts.ts";
import { COUNTER_SPOT, FLAG_SPOT, KEYS, SHOP_SPOT, STEPS } from "../src/stories.ts";
import { speechOf, TALK_DISTANCE, VILLAGER_RADIUS, Villagers } from "../src/villagers.ts";
import { createWalkGrid } from "../src/walk-path.ts";
import { createWorld } from "../src/world.ts";

const world = createWorld(Object.values(AREAS));
const areaOf = new Map(world.areas.flatMap((area) => (area.local.residents ?? []).map(({ who }) => [who, area])));
const routine = new Routine(world.areas.flatMap((area) => area.local.residents ?? []));
const grids = new Map(world.areas.map((area) => [area, createWalkGrid({ ...area.local, center: { x: 0, z: 0 } })]));
const gridIn = (id) => grids.get(world.areas.find((area) => area.id === id));
const stroll = (who, plan = routine) => new Stroll(plan, who, walkVia((from, to, id) => gridIn(id ?? areaOf.get(who).id).find(from, to)));
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const WHO = ["cook", "gourmet", "bookseller", "explorer"];
const middleOf = ({ slot, start }) => start + slotSeconds(slot) - 1;

test("役割のある4人全員に、朝昼夕夜の予定がある", () => {
  assert.deepEqual(routine.residents.sort(), [...WHO].sort());
  for (const who of WHO) {
    assert.deepEqual(Object.keys(PLAN[who]), SLOTS.map(({ slot }) => slot));
    assert.equal(new Set(routine.stopsOf(who).map(({ key }) => key)).size, 4, `${who}は4か所を回る`);
  }
});

test("1日のどの時刻でも、その時刻を含むこまと、その前にいたこまを示す", () => {
  const split = new Routine(world.areas.flatMap((area) => area.local.residents ?? []));
  const spots = routine.stopsOf("cook").slice(0, 3);
  split.change("cook", "day", spots);
  split.change("explorer", "night", [spots[0], "post"]);
  for (const plan of [routine, split]) {
    for (const who of WHO) {
      const stops = plan.stopsOf(who);
      for (let time = 0; time < CYCLE_SECONDS; time += 0.25) {
        const { stop, from, elapsed } = plan.due(who, time);
        const i = stops.findIndex(({ slot, start }) => slot === stop.slot && start === stop.start);
        assert.ok(elapsed >= 0 && elapsed <= stop.seconds + 1e-6, `${who}の${time}秒`);
        assert.deepEqual(stop, stops[i]);
        assert.deepEqual(from, stops.at(i - 1), `${who}の${time}秒の、前のこま`);
      }
    }
  }
});

test("利用者が見ていてもいなくても、1日の間に4か所すべてに、その時間帯のうちに着く", () => {
  const DT = 0.5;
  for (const who of WHO) {
    for (const seen of [true, false]) {
      const s = stroll(who);
      const reached = new Set();
      for (let time = 0; time < CYCLE_SECONDS * 2; time += DT) {
        s.update(DT, time, { seen });
        const { stop, elapsed } = routine.due(who, time);
        if (elapsed > stop.seconds - 2) {
          assert.ok(s.arrived && gap(s.point, stop) < 0.01, `${who} ${stop.slot}に着いていない`);
          reached.add(stop.slot);
        }
      }
      assert.equal(reached.size, 4, `${who}`);
    }
  }
});

test("どの予定の道のりも、着いたとみなす長さより短く、道すじを探さずに置いても、探したときと同じ所に着いている", () => {
  const changed = new Routine(world.areas.flatMap((area) => area.local.residents ?? []));
  let told = false;
  let keeper = null;
  let day = 0;
  settle(changed, { told: () => told, keeper: () => keeper }, () => day);
  for (told of [false, true]) {
    for (keeper of [null, ...WHO]) {
      for (day of TOUR.keys()) {
        for (const who of WHO) {
          const home = areaOf.get(who).id;
          const s = stroll(who, changed);
          const stops = changed.stopsOf(who).map((stop) => ({ ...stop, area: stop.area ?? home }));
          stops.forEach((to, i) => {
            if (to.opens) return;
            const from = stops.at(i - 1);
            const { length } = s.lineOf(from, to);
            assert.ok(length <= gap(from, to) * DETOUR.times + DETOUR.metres, `${who} ${from.doing}から${to.doing}まで ${length}`);
          });
        }
      }
    }
  }
  const s = new Stroll(routine, "gourmet", () => assert.fail("道すじを探した"));
  s.place(0);
  assert.deepEqual([s.arrived, s.stop.key, s.point.x, s.point.z], [true, routine.due("gourmet", 0).stop.key, routine.due("gourmet", 0).stop.x, routine.due("gourmet", 0).stop.z]);
});

test("歩く道は物にめり込まず、車道は渡るだけで、途切れず進む", () => {
  for (const who of WHO) {
    const area = areaOf.get(who);
    const s = stroll(who);
    const stops = routine.stopsOf(who);
    stops.forEach((to, i) => {
      const from = stops.at(i - 1);
      const line = s.lineOf(from, to);
      let onRoad = 0;
      for (let d = 0; d <= line.length; d += 0.2) {
        s.path = line;
        s.walked = d;
        s.stop = to;
        const p = s.walked < line.length ? s.point : to;
        const at = { x: p.x + area.center.x, z: p.z + area.center.z };
        onRoad = area.distanceToRoad(at) < 2.5 ? onRoad + 0.2 : 0;
        assert.ok(onRoad < 9, `${who} ${to.slot}へ向かう道が車道に長く乗る`);
        // 出入り口と持ち場のそばは、ひとまたぎと台の分だけ物に近い
        if ([from, to].some((end) => gap(p, end) < 1 || (end.via && gap(p, end) <= gap(end, end.via)))) continue;
        for (const o of area.local.obstacles) {
          const near = "r" in o ? o : { x: Math.max(o.minX, Math.min(p.x, o.maxX)), z: Math.max(o.minZ, Math.min(p.z, o.maxZ)) };
          assert.ok(gap(p, near) > (o.r ?? 0) + VILLAGER_RADIUS - 0.1, `${who} ${to.slot}: (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
        }
      }
    });
  }
});

test("どの時刻でも、住人の居場所は歩ける所のすぐそばで、眠る所は呼び鈴を置ける", () => {
  for (const who of WHO) {
    const s = stroll(who);
    for (let time = 0; time < CYCLE_SECONDS; time += 3) {
      s.place(time);
      const reach = s.arrived ? s.stop.reach : TALK_DISTANCE;
      const grid = grids.get(areaOf.get(who));
      const around = Array.from({ length: 16 }, (_, i) => i * (Math.PI / 8))
        .map((a) => ({ x: s.point.x + Math.sin(a) * reach, z: s.point.z + Math.cos(a) * reach }));
      // 出入り口をまたいでいる間は、着くか離れるまで待てば会える
      if (!s.stop.via && !s.from.via) assert.ok(around.some(grid.free), `${who} ${time}秒`);
    }
  }
});

test("居場所は時計だけで決まり、開き直しても同じになる", () => {
  for (const who of WHO) {
    const walked = stroll(who);
    for (let time = 0; time <= NIGHT_TIME + 5; time += 0.25) walked.update(0.25, time, { seen: true });
    const reopened = stroll(who);
    reopened.place(NIGHT_TIME + 5);
    assert.ok(gap(walked.point, reopened.point) < 0.5, who);
    reopened.place(NIGHT_TIME + 5 + CYCLE_SECONDS);
    assert.ok(gap(walked.point, reopened.point) < 0.5, `${who} 次の日`);
  }
});

test("昼夜を手で切り替えると、見えている住人は、いた所から夜の場所へ歩く", () => {
  const s = stroll("gourmet");
  s.update(0.1, 100, { seen: true });
  s.update(0.1, 101, { seen: true });
  const before = s.point;
  s.update(0.1, NIGHT_TIME, { seen: true });
  assert.ok(gap(before, s.point) < 0.5);
  for (let t = 0; t < 120; t += 0.5) s.update(0.5, NIGHT_TIME + t, { seen: true });
  assert.ok(s.arrived && s.stop.sleep);
});

test("依頼や話の相手として待つ間は、時間が変わっても行き先を変えない", () => {
  for (const seen of [true, false]) {
    const s = stroll("bookseller");
    s.place(5);
    for (let time = 5; time < CYCLE_SECONDS; time += 1) s.update(1, time, { seen, held: true });
    assert.ok(s.stop.post);
  }
});

test("話しかけられている間は立ち止まり、離れるとまた歩く", () => {
  const s = stroll("explorer");
  s.place(91);
  const at = s.point;
  s.update(1, 92, { seen: true, waiting: true });
  assert.ok(gap(at, s.point) < 0.01);
  s.update(1, 93, { seen: true });
  assert.ok(Math.abs(gap(at, s.point) - WALK_SPEED) < 0.3);
});

test("予定は条件つきで差し替えられ、1つの時間帯に順に回る場所も足せる", () => {
  const changed = new Routine([...routine.posts.values()]);
  let told = false;
  const spot = (x) => ({ x, z: -19.6, face: 0, doing: `地区${x}` });
  changed.change("explorer", "day", [spot(-4), spot(0), spot(4)], () => told);
  const dayOf = () => changed.stopsOf("explorer").filter(({ slot }) => slot === "day");
  assert.equal(dayOf().length, 1);
  told = true;
  assert.deepEqual(dayOf().map(({ x }) => x), [-4, 0, 4]);
  assert.equal(changed.due("explorer", SLOTS[1].start + slotSeconds("day") / 2).stop.x, 0);
  changed.change("explorer", "day", "post", () => true);
  assert.ok(dayOf()[0].post);
});

test("どの時間帯に受けても、住人の依頼は始まり、持ち場へ着くまで制限時間が減らない", () => {
  for (const who of WHO) {
    const area = areaOf.get(who);
    const missions = area.missions.filter(({ from }) => from === who);
    for (const time of SLOTS.map(middleOf)) {
      const at = routine.due(who, time).stop;
      const player = { x: at.x + area.center.x, z: at.z + area.center.z };
      for (const source of missions) {
        const post = { ...source.start };
        const mission = { ...source, post, start: player, away: !at.post };
        const unlocked = Object.fromEntries(missions.map(({ title }) => [title, 9]));
        const board = new MissionBoard(missions.map((m) => (m === source ? mission : m)), { money: 0, done: unlocked });
        board.choose(mission);
        board.accept(who);
        assert.equal(board.update(0.1, player).type, "started", `${who} ${source.title}`);
        const { timeLeft } = board;
        board.update(0.1, player);
        if (!at.post && gap(player, post) > 3) assert.equal(board.timeLeft, timeLeft);
        if (Number.isFinite(timeLeft)) {
          board.update(0.1, post);
          board.update(1, post);
          assert.ok(board.timeLeft < timeLeft, "持ち場に着くと減り始める");
        }
      }
    }
  }
});

test("持ち場を離れた住人も歩いて見え、眠る間は話しかけられず、道もふさがない", () => {
  const villagers = new Villagers([], 1, [{ who: "cook", x: 0, z: 0, face: 0 }]);
  const [v] = villagers.list;
  const visitor = { x: 0.5, z: 0 };
  v.strolling = true;
  villagers.update(0.1, [], [], null);
  assert.ok(v.moving);
  Object.assign(v, { strolling: false, asleep: true });
  villagers.update(0.1, [], [], visitor);
  assert.ok(!v.talking && villagers.circles[0].r === 0);
});

test("出かけた先では、していることの一言を最初に話す", () => {
  const villager = { talking: true, talks: 1, greeting: 0, post: { face: 0 }, doingLine: "読書中です" };
  assert.equal(speechOf(villager, 0, ["こんにちは"]), "読書中です");
  assert.equal(speechOf({ ...villager, talks: 2 }, 0, ["こんにちは"]), "こんにちは");
});

const meadow = world.areas.find(({ id }) => id === "meadow");
const later = (day = 0, keeper = null) => {
  const plan = new Routine(world.areas.flatMap((area) => (area.local.residents ?? []).map((post) => ({ ...post, area: area.id }))));
  settle(plan, { told: () => true, keeper: () => keeper }, () => day);
  return plan;
};
const at = (plan, who, slot) => plan.stopsOf(who).find((stop) => stop.slot === slot);

test("その後の話を聞くと、4人の過ごし方が変わり、ほかの時間はそのまま", () => {
  const plan = later();
  assert.deepEqual([at(plan, "cook", "morning").area, at(plan, "cook", "morning").doing], ["meadow", WATERSIDE.doing]);
  assert.equal(at(plan, "cook", "day").area, "forest");
  assert.equal(at(plan, "gourmet", "evening").doing, SNACKS.doing);
  assert.equal(at(plan, "bookseller", "night").doing, READING.doing);
  assert.ok(!at(plan, "bookseller", "night").sleep);
  assert.equal(at(plan, "explorer", "morning").area, "field");
});

test("探検家は昼に草原へ来て、1日に1地区ずつ順に回る", () => {
  const visited = [0, 1, 2, 3, 4].map((day) => districtOf(at(later(day), "explorer", "day")));
  assert.deepEqual(visited, ["houses", "park", "water", "farm", "houses"]);
});

test("店番の人は、夕方と夜にまるた屋へ来る", () => {
  const plan = later(0, "explorer");
  for (const slot of ["evening", "night"]) assert.equal(at(plan, "explorer", slot).doing, KEEPING.doing);
  assert.equal(at(plan, "cook", "evening").area, "forest");
});

test("別のエリアへは、移る様子が映る間は移らず、映らなくなると移る", () => {
  const plan = later();
  const s = new Stroll(plan, "cook", walkVia(() => null));
  let shown = true;
  s.mayMove = () => !shown;
  const morning = SLOTS[0].start;
  const night = SLOTS[3].start + 1;
  s.place(night);
  for (const seen of [true, false]) {
    s.update(1, morning + 30, { seen });
    assert.equal(s.stop.area, "forest");
  }
  shown = false;
  s.update(1, morning + 30, { seen: false });
  assert.equal(s.stop.area, "meadow");
});

test("呼び戻す先は、朝の予定が差し替わっていても持ち場", () => {
  const home = later().homeStop("cook");
  assert.deepEqual([home.area, home.post], ["forest", true]);
});

test("出かけ先もお店も旗も、道や物に重ならず、歩いて立てる", () => {
  const grid = grids.get(meadow);
  const spots = [WATERSIDE, SNACKS, READING, KEEPING, ...TOUR, SHOP_SPOT, COUNTER_SPOT, FLAG_SPOT,
    ...KEYS.flatMap((who) => STEPS[who].flat().flatMap((step) => step.spots ?? [])).filter(({ area, key }) => area === "meadow" && !STEPS.picnic[0][0].spots.some((spot) => spot.key === key))];
  for (const spot of spots) assert.ok(grid.free(spot), `${spot.key ?? spot.doing} (${spot.x}, ${spot.z})`);
  for (const spot of [SHOP_SPOT, FLAG_SPOT]) {
    const world = { x: spot.x + meadow.center.x, z: spot.z + meadow.center.z };
    assert.ok(meadow.distanceToRoad(world) > 3, `${spot.key}が車道に近い`);
  }
  const shop = [SHOP_SPOT, COUNTER_SPOT, FLAG_SPOT, ...STEPS.maruta[0][4].spots];
  for (const spot of shop) {
    for (const car of meadow.local.parking) assert.ok(gap(spot, car) > 3, `${spot.key}が停めた車に近い`);
    for (const { start } of meadow.local.missions) assert.ok(gap(spot, start) > 2, `${spot.key}が依頼の光に近い`);
  }
});
