import assert from "node:assert/strict";
import { test } from "node:test";
import { createWorld } from "../src/world.ts";
import { meadow as area } from "../src/areas/meadow/index.js";
import { ROAD_WIDTH } from "../src/layout.ts";
import { Traffic } from "../src/traffic.ts";
import { carCircles } from "../src/vehicle.ts";
import * as AREAS from "../src/areas/index.js";
import { ARMOR_VOICE } from "../src/voices.ts";
import { speechOf, TALK_DISTANCE, VILLAGER_LOOKS, VILLAGER_RADIUS, villagerLooks, Villagers } from "../src/villagers.ts";

const { areas: [meadow] } = createWorld([area]);
const { circuits, distanceToRoad, obstacles, parking: PARKING } = meadow;

const DT = 1 / 30;
const CARS = PARKING.map((place) => ({ ...place, speed: 0 }));
const PARKED = CARS.flatMap(carCircles);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test("10分歩いても、車道に出ず、物・車・ほかの住人にめり込まない", () => {
  const villagers = new Villagers(circuits, 8);
  const traffic = new Traffic(meadow, 5);
  const walked = villagers.list.map(() => 0);
  for (let t = 0; t < 600; t += DT) {
    const before = villagers.list.map(({ x, z }) => ({ x, z }));
    traffic.update(DT, [...PARKED, ...villagers.circles], { x: 999, z: 999 });
    villagers.update(DT, [], CARS, null);
    villagers.list.forEach((v, i) => {
      walked[i] += gap(v, before[i]);
      assert.ok(distanceToRoad(v) > ROAD_WIDTH / 2, "車道");
      for (const c of [...PARKED, ...traffic.circles, ...villagers.circles.filter((_, k) => k !== i)]) {
        assert.ok(gap(v, c) > c.r + VILLAGER_RADIUS - 0.02, `住人${i} (${v.x.toFixed(1)}, ${v.z.toFixed(1)})`);
      }
      for (const o of obstacles) {
        const x = "r" in o ? o.x : Math.max(o.minX, Math.min(v.x, o.maxX));
        const z = "r" in o ? o.z : Math.max(o.minZ, Math.min(v.z, o.maxZ));
        assert.ok(gap(v, { x, z }) > (o.r ?? 0) + VILLAGER_RADIUS, "建物や木");
      }
    });
  }
  assert.ok(Math.min(...walked) > 150, `歩いた距離 ${walked.map(Math.round)}`);
});

test("近づくと立ち止まってこちらを向き、離れるとまた歩き出す", () => {
  const villagers = new Villagers(circuits, 1);
  const [v] = villagers.list;
  const visitor = { x: v.x + TALK_DISTANCE * 0.7, z: v.z + 0.3 };
  const start = { x: v.x, z: v.z };
  for (let t = 0; t < 2; t += DT) villagers.update(DT, [], [], visitor);
  assert.ok(v.talking && !v.moving);
  assert.equal(gap(v, start), 0);
  assert.ok(Math.abs(v.heading - Math.atan2(visitor.x - v.x, visitor.z - v.z)) < 0.01);
  villagers.update(DT, [], [], null);
  assert.ok(!v.talking && v.moving);
});

test("道をふさがれると、待ってから引き返す", () => {
  const villagers = new Villagers(circuits, 1);
  const [v] = villagers.list;
  const { way } = v;
  const wall = { x: v.x + Math.sin(v.heading) * 1.5, z: v.z + Math.cos(v.heading) * 1.5, r: 0.6 };
  for (let t = 0; t < 5; t += DT) villagers.update(DT, [wall], [], null);
  assert.equal(v.way, -way);
  assert.ok(gap(v, wall) > 1.5);
});

/** 住人の手前から車を走らせ、すれ違うまでの様子を調べる。side は住人から見た横のずれ。 */
function driveBy(side, speed) {
  const villagers = new Villagers(circuits, 1);
  const [v] = villagers.list;
  // 横のずれを保つため、その場に立たせておく
  Object.assign(v, { greeting: 99, friend: { x: v.x, z: v.z + 1 } });
  const car = { x: v.x - 12, z: v.z + side, heading: Math.PI / 2, speed };
  let highest = 0;
  let lowestInCar = Infinity;
  for (let t = 0; t < 24 / speed; t += DT) {
    car.x += speed * DT;
    villagers.update(DT, [], [car], null);
    highest = Math.max(highest, v.height);
    if (carCircles(car).some((c) => gap(c, v) < c.r)) lowestInCar = Math.min(lowestInCar, v.height);
  }
  for (let t = 0; t < 1; t += DT) villagers.update(DT, [], [], null);
  return { highest, lowestInCar, landed: v.height === 0 };
}

for (const speed of [3, 8, 11]) {
  test(`時速${Math.round(speed * 3.6)}kmの車が来ると、車体より高く跳んでよけ、また降りる`, () => {
    const { lowestInCar, landed } = driveBy(0, speed);
    assert.ok(lowestInCar > 0.85, `${lowestInCar}`);
    assert.ok(landed);
  });
}

test("車道の車線を通る車には、いちいち跳ばない", () => {
  assert.equal(driveBy(-1.3, 8).highest, 0);
});

const KINDS = VILLAGER_LOOKS.length;
const areas = createWorld(Object.values(AREAS)).areas;
const looks = () => villagerLooks(areas);

test("住人の姿は、町のどこかに全種類が登場し、どのエリアにも5種類以上いる", () => {
  assert.equal(new Set(looks().flat()).size, KINDS);
  looks().forEach((list, i) => {
    assert.equal(list.length, areas[i].villagers);
    assert.ok(new Set(list).size >= 5, areas[i].id);
  });
});

test("最初にいる草原には、甲冑の住人と、草原に持ち場のある2人がいる", () => {
  const home = looks()[areas.findIndex((area) => !area.side)].map((kind) => VILLAGER_LOOKS[kind]);
  for (const name of ["armor", "gourmet", "bookseller"]) assert.ok(home.includes(name), name);
});

test("同じ散歩道を回る2人は、違う姿になる", () => {
  looks().forEach((list, a) => {
    const walking = list.length - (areas[a].residents?.length ?? 0);
    for (let i = areas[a].circuits.length; i < walking; i++)
      assert.notEqual(list[i], list[i - areas[a].circuits.length], areas[a].id);
  });
});

const AREA_LINES = ["一", "二", "三"];
const still = { dodging: false, talking: false, talks: 0, greeting: 0 };

test("専用の声を持つ住人は、話しかけるたびに自分のせりふを順に話し、あいさつも自分のものになる", () => {
  const said = [1, 2, 3].map((talks) => speechOf({ ...still, talking: true, talks }, 0, AREA_LINES, ARMOR_VOICE));
  assert.deepEqual(said, [1, 2, 3].map((i) => ARMOR_VOICE.lines[i]));
  assert.equal(speechOf({ ...still, greeting: 1 }, 0, AREA_LINES, ARMOR_VOICE), ARMOR_VOICE.greeting);
});

test("専用の声が無い住人は、エリアのせりふと「やあ！」を話す", () => {
  assert.equal(speechOf({ ...still, talking: true, talks: 1 }, 0, AREA_LINES), "二");
  assert.equal(speechOf({ ...still, greeting: 1 }, 0, AREA_LINES), "やあ！");
});

test("車をよける間は声にかかわらず「わっ！」、何もないときは黙る", () => {
  assert.equal(speechOf({ ...still, dodging: true, talking: true }, 0, AREA_LINES, ARMOR_VOICE), "わっ！");
  assert.equal(speechOf(still, 0, AREA_LINES, ARMOR_VOICE), null);
});

test("甲冑の住人のせりふは、吹き出しでつぶれない13文字以内で、エリアのせりふと重ならない", () => {
  const areaLines = new Set(Object.values(AREAS).flatMap((area) => area.lines));
  for (const line of [ARMOR_VOICE.greeting, ...ARMOR_VOICE.lines]) {
    assert.ok([...line].length <= 13, line);
    assert.ok(!areaLines.has(line), line);
  }
});

/** 客席に呼んだ住人を、seconds だけ進める。 */
function audienceOf(seconds) {
  const circuit = createWorld([area]).areas[0].circuits[0];
  const villagers = new Villagers([circuit], 3);
  const seats = [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 2, z: 0 }];
  const step = (time) => {
    for (let t = 0; t < time; t += 1 / 30) villagers.update(1 / 30, [], [], null);
  };
  villagers.gather(seats, { x: 1, z: -3 }, [], [{ minX: -100, maxX: 100, minZ: -100, maxZ: 100 }]);
  step(seconds);
  return { villagers, seats, step };
}

test("客席に呼んだ住人は、それぞれの席に着く", () => {
  const { villagers, seats } = audienceOf(30);
  for (const v of villagers.list) assert.ok(seats.some((s) => Math.hypot(v.x - s.x, v.z - s.z) < 0.5), `${v.x},${v.z}`);
});

test("客席へ向かう住人は、途中に立つ人に重ならず、横を回って席に着く", () => {
  const open = [{ minX: -100, maxX: 100, minZ: -100, maxZ: 100 }];
  for (const aside of [0, 0.2, -0.2]) {
    const villagers = new Villagers([createWorld([area]).areas[0].circuits[0]], 1);
    const [v] = villagers.list;
    const seat = { x: v.x + 6, z: v.z };
    const person = { x: v.x + 3, z: v.z + aside, r: 0.36 };
    villagers.gather([seat], { x: seat.x, z: seat.z - 3 }, [], open);
    for (let t = 0; t < 12; t += DT) {
      villagers.update(DT, [person], [], null);
      assert.ok(gap(v, person) > person.r + VILLAGER_RADIUS - 1e-6, `${aside}: ${gap(v, person)}`);
    }
    assert.ok(gap(v, seat) < 0.1, `${aside}: 席まで${gap(v, seat)}`);
  }
});

test("席の上に人が立っている間は、その人を押さずにそばで待つ", () => {
  const villagers = new Villagers([createWorld([area]).areas[0].circuits[0]], 1);
  const [v] = villagers.list;
  const seat = { x: v.x + 4, z: v.z, r: 0.36 };
  villagers.gather([seat], { x: seat.x, z: seat.z - 3 }, [], [{ minX: -100, maxX: 100, minZ: -100, maxZ: 100 }]);
  for (let t = 0; t < 12; t += DT) {
    villagers.update(DT, [seat], [], null);
    assert.ok(gap(v, seat) > seat.r + VILLAGER_RADIUS - 1e-6);
  }
  assert.ok(gap(v, seat) < 1);
});

test("客席の住人は、喜ぶと跳ね、舞台の脇の2人だけが話す", () => {
  const { villagers, step } = audienceOf(30);
  villagers.cheer("いいね！", 0.3);
  step(0.2);
  assert.ok(villagers.list.every((v) => v.height > 0));
  const said = villagers.list.map((v) => speechOf(v, 0, ["a"], undefined, false));
  assert.equal(said.filter((text) => text === "いいね！").length, 2);
});

test("散歩へ帰すと、来た道を戻り、また歩き出す", () => {
  const { villagers, step } = audienceOf(30);
  villagers.disperse();
  step(40);
  assert.ok(villagers.list.every((v) => !v.audience));
  const moved = villagers.list.map(({ x, z }) => ({ x, z }));
  step(5);
  assert.ok(villagers.list.some((v, i) => Math.hypot(v.x - moved[i].x, v.z - moved[i].z) > 0.5));
});
