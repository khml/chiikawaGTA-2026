import assert from "node:assert/strict";
import { test } from "node:test";
import { template } from "../src/areas/_template/index.js";
import * as AREAS from "../src/areas/index.js";
import { CYCLE_SECONDS } from "../src/daytime.ts";
import { distanceToLine, halfOf, ROAD_WIDTH } from "../src/layout.ts";
import { BODY_RADIUS, resolvePosition, square } from "../src/movement.ts";
import { CAR_RADIUS, carCircles } from "../src/vehicle.ts";
import {
  residentsIn, speechOf, TALK_DISTANCE, VILLAGER_LOOKS, VILLAGER_RADIUS, villagerLooks, Villagers,
} from "../src/villagers.ts";
import { RESIDENT_VOICES } from "../src/voices.ts";
import { createWorld } from "../src/world.ts";

const DT = 1 / 30;
// 料理番のモデルの背丈と、ラーメン屋の屋根の下端
const COOK_TALL = 1.27;
const ROOF = 2.3;
const FOUR = ["cook", "gourmet", "bookseller", "explorer"];
const POSTED = {
  innkeeper: "mountain", bellkeeper: "mountain", hutkeeper: "mountain", grower: "mountain",
  miller: "village", shipwright: "village", farmer: "village",
};
const PLACES = { cook: "forest", gourmet: "meadow", bookseller: "meadow", explorer: "field" };
const { areas } = createWorld(Object.values(AREAS));
const hub = Object.values(AREAS).find((area) => !area.side);
const withTemplate = createWorld([hub, template]).areas[1];
const looks = villagerLooks(areas);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const populate = (area) => new Villagers(area.circuits, area.villagers, residentsIn(area));
const everyone = areas.flatMap((area) => residentsIn(area).map((resident) => ({ area, resident })));
const found = (who) => everyone.find(({ resident }) => resident.who === who);

test("持ち場の住人は、それぞれの居場所のエリアに1人ずついる", () => {
  assert.deepEqual(everyone.map(({ area, resident }) => `${resident.who}:${area.id}`).sort(),
    [...FOUR.map((who) => `${who}:${PLACES[who]}`), ...Object.entries(POSTED).map(([who, id]) => `${who}:${id}`)].sort());
});

test("4人と同じ姿は散歩道を歩かず、どのエリアの人数も変わらない", () => {
  areas.forEach((area, i) => {
    const villagers = populate(area);
    assert.equal(looks[i].length, area.villagers, area.id);
    assert.equal(villagers.list.length, area.villagers, area.id);
    villagers.list.forEach((v, k) => {
      const who = VILLAGER_LOOKS[looks[i][k]];
      if (v.post) assert.equal(who, v.who);
      else assert.ok(!FOUR.includes(who), `${area.id} ${who}`);
    });
  });
});

test("居場所にいる住人は、昼と夜がひとめぐりしても持ち場を動かない", () => {
  for (const area of [...areas, withTemplate]) {
    const villagers = populate(area);
    const posts = villagers.list.filter((v) => v.post);
    const before = posts.map(({ x, z, heading }) => ({ x, z, heading }));
    for (let t = 0; t < CYCLE_SECONDS; t += DT) villagers.update(DT, [], [], null);
    posts.forEach(({ x, z, heading }, i) => assert.deepEqual({ x, z, heading }, before[i], area.id));
  }
});

test("ひな型には、居場所のある住人の例がある", () => {
  assert.ok(residentsIn(withTemplate).length);
});

for (const who of FOUR) {
  test(`${who}は、近づくとあいさつしてこちらを向き、そばまで行くと話し、離れると元の向きに戻る`, () => {
    const { area, resident } = found(who);
    const villagers = populate(area);
    const v = villagers.list.find((o) => o.who === who);
    const reach = resident.reach ?? TALK_DISTANCE;
    const stand = (distance) => ({
      x: v.x + Math.sin(resident.face + 0.6) * distance, z: v.z + Math.cos(resident.face + 0.6) * distance,
    });
    const run = (visitor, seconds) => {
      for (let t = 0; t < seconds; t += DT) villagers.update(DT, [], [], visitor);
    };
    run(stand(reach + 0.8), 0.6);
    assert.ok(!v.talking && v.greeting > 0);
    assert.ok(Math.abs(v.heading - (resident.face + 0.6)) < 0.05);
    run(stand(reach - 0.2), 0.5);
    assert.ok(v.talking);
    run(null, 4);
    assert.ok(Math.abs(v.heading - resident.face) < 0.01);
  });

  test(`${who}は、車が来ると跳んでよけ、元の場所へ戻る`, () => {
    const { area } = found(who);
    const villagers = populate(area);
    const v = villagers.list.find((o) => o.who === who);
    const home = { x: v.x, z: v.z };
    const car = { x: v.x - 8, z: v.z, heading: Math.PI / 2, speed: 8 };
    let lowestInCar = Infinity;
    let peak = 0;
    for (let t = 0; t < 2; t += DT) {
      car.x += car.speed * DT;
      villagers.update(DT, [], [car], null);
      peak = Math.max(peak, v.height);
      if (carCircles(car).some((c) => gap(c, v) < c.r)) lowestInCar = Math.min(lowestInCar, v.height);
    }
    for (let t = 0; t < 1; t += DT) villagers.update(DT, [], [], null);
    // 料理番は店の中なので小さく跳ぶ。車はカウンターより奥へ入れない
    if (who === "cook") assert.ok(peak > 0.2 && v.lift + peak + COOK_TALL < ROOF, `${v.lift + peak + COOK_TALL}`);
    else assert.ok(lowestInCar > 0.85, `${lowestInCar}`);
    assert.equal(v.height, 0);
    assert.deepEqual({ x: v.x, z: v.z }, home);
  });

  test(`${who}のあいさつとせりふ6つは、13文字以内の自分だけの言葉`, () => {
    const { greeting, lines, night } = RESIDENT_VOICES[who];
    assert.equal(lines.length, 5);
    const others = [...Object.values(AREAS).flatMap((area) => area.lines),
      ...FOUR.filter((other) => other !== who).flatMap((other) => [RESIDENT_VOICES[other].greeting, ...RESIDENT_VOICES[other].lines, RESIDENT_VOICES[other].night])];
    for (const line of [greeting, ...lines, night]) {
      assert.ok([...line].length <= 13, line);
      assert.ok(!others.includes(line), line);
    }
  });

  test(`${who}は話しかけるたびに順に話し、夜だけのせりふは夜にだけ混ざる`, () => {
    const voice = RESIDENT_VOICES[who];
    const said = (night) => new Set(Array.from({ length: 12 }, (_, talks) =>
      speechOf({ talking: true, talks }, 0, ["エリアの声"], voice, night)));
    assert.deepEqual(said(false), new Set(voice.lines));
    assert.deepEqual(said(true), new Set([...voice.lines, voice.night]));
  });
}

test("居場所の物は、道、散歩道、依頼の目的地をふさがない", () => {
  const things = [...areas, withTemplate].flatMap((area) => residentsIn(area)
    .filter(({ thing }) => thing).map(({ thing }) => ({ area, thing })));
  assert.ok(things.length >= 3);
  for (const { area, thing } of things) {
    const label = `${area.id} ${thing.kind}`;
    assert.ok(area.distanceToRoad(thing) - thing.r > ROAD_WIDTH / 2, label);
    for (const { points } of area.circuits) assert.ok(distanceToLine(thing, points) - thing.r > VILLAGER_RADIUS, label);
    for (const { start, stages } of area.missions) {
      for (const spot of [start, ...stages.flatMap((s) => s.targets)]) assert.ok(gap(spot, thing) - thing.r > CAR_RADIUS, label);
    }
  }
});

test("歩いて近づける場所が、どの居場所の住人の話せる距離の中にある", () => {
  for (const { area, resident } of everyone) {
    const reach = resident.reach ?? TALK_DISTANCE;
    const free = Array.from({ length: 72 }, (_, i) => {
      const a = (i / 72) * Math.PI * 2;
      return { x: resident.x + Math.sin(a) * (reach - 0.1), z: resident.z + Math.cos(a) * (reach - 0.1) };
    }).filter((p) => area.obstacles.every((o) => ("r" in o ? gap(p, o) > o.r + BODY_RADIUS
      : Math.hypot(Math.max(o.minX - p.x, 0, p.x - o.maxX), Math.max(o.minZ - p.z, 0, p.z - o.maxZ)) > BODY_RADIUS)));
    assert.ok(free.length >= 8, `${resident.who} ${free.length}`);
  }
});

test("居場所の住人は、植物や建物の中に立たない（料理番は店の中に立つ）", () => {
  for (const { area, resident } of everyone.filter(({ resident: r }) => r.who !== "cook")) {
    for (const o of area.obstacles.filter((o) => "r" in o)) assert.ok(gap(resident, o) - o.r > VILLAGER_RADIUS, `${resident.who} ${JSON.stringify(o)}`);
    for (const { points } of area.circuits) assert.ok(distanceToLine(resident, points) > VILLAGER_RADIUS * 2, resident.who);
    assert.ok(area.distanceToRoad(resident) > ROAD_WIDTH / 2 + VILLAGER_RADIUS, resident.who);
  }
});

test("どの居場所の住人も、置いた物をはさんだ正面から話しかけられる", () => {
  for (const { area, resident } of everyone) {
    const reach = resident.reach ?? TALK_DISTANCE;
    const front = { x: resident.x + Math.sin(resident.face) * (reach - 0.1), z: resident.z + Math.cos(resident.face) * (reach - 0.1) };
    const stopped = resolvePosition(front, area.obstacles, [square(halfOf(area), area.center)]);
    assert.ok(gap(stopped, front) < 0.01, resident.who);
  }
});

test("食いしん坊は食卓、本屋は道ばた、探検家は受付の机のそばにいる", () => {
  const near = (who, kind) => {
    const { area, resident } = found(who);
    const mark = area.landmarks.find((o) => o.kind === kind);
    assert.ok(gap(resident, mark) - mark.r < 1.2, `${who} ${gap(resident, mark) - mark.r}`);
  };
  near("gourmet", "table");
  near("explorer", "desk");
  const { area, resident } = found("bookseller");
  assert.ok(area.distanceToRoad(resident) - ROAD_WIDTH / 2 < 3);
});

test("持ち場の住人と置いた物に、植物が重ならない", () => {
  for (const { area, resident } of everyone.filter(({ resident: r }) => r.who !== "cook")) {
    for (const spot of [{ ...resident, r: VILLAGER_RADIUS }, resident.thing].filter(Boolean)) {
      for (const plant of area.plants) assert.ok(gap(spot, plant) > spot.r + plant.r, `${resident.who} ${plant.kind} ${gap(spot, plant)}`);
    }
  }
});

test("持ち場の住人は、壊れた小物の復帰を止めない", () => {
  for (const area of areas) {
    const villagers = populate(area);
    const walking = villagers.list.filter((v) => !v.post);
    assert.deepEqual(villagers.passingCircles.map(({ x, z }) => `${x},${z}`), walking.map(({ x, z }) => `${x},${z}`), area.id);
  }
});
