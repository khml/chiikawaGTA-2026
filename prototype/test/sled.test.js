import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { RESERVED } from "../src/areas/mountain/reserved.ts";
import {
  COUNTER, COURSES, coursePlay, createSled, headingTo, HUT, JumpMeter, readRecords, SLED_LIMIT, SLED_MAX, SLED_MISSIONS, SledBook,
  sledHeight, stepSled,
} from "../src/areas/mountain/sled.ts";
import * as AREAS from "../src/areas/index.js";
import { CarBody } from "../src/car-body.ts";
import { RAMP_PLACES, rampsIn } from "../src/loose.ts";
import { MissionBoard } from "../src/missions.ts";
import { resolvePosition, square } from "../src/movement.ts";
import { loadPhysics, Physics } from "../src/physics.ts";
import { markOf, missionsOf, restorable, takeUp } from "../src/resume.ts";
import { groundAt, useGround } from "../src/terrain.ts";
import { TICK_SECONDS } from "../src/ticks.ts";
import { collideCar, driveCar, MAX_SPEED, TURBO_SPEED } from "../src/vehicle.ts";
import { createWorld } from "../src/world.ts";

const world = createWorld(Object.values(AREAS));
const area = world.areas.find(({ id }) => id === "mountain");
const { center } = area;
const at = ({ x, z }) => ({ x: center.x + x, z: center.z + z });
const local = ({ x, z }) => ({ x: x - center.x, z: z - center.z });
const ramps = rampsIn(area);
const obstacles = [...area.obstacles, { ...at(HUT), r: HUT.r }];
const sledWorld = { obstacles, bounds: [square(SLED_LIMIT, center)], ramps };
const inside = (p, limit = SLED_LIMIT) => Math.abs(p.x - center.x) <= limit && Math.abs(p.z - center.z) <= limit;
const STILL = { steer: 0, push: false, brake: false };
const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

before(async () => {
  await loadPhysics();
  useGround(world.heightAt);
});
after(() => useGround(null));

/** 次の旗へ向けて、こぎながらすべる。 */
function run(id) {
  const [start, ...gates] = COURSES[id].points.map(at);
  const sled = createSled(start, headingTo(start, gates[0]));
  const play = coursePlay(id, gates, COURSES[id].radius);
  play.riding = true;
  const events = [];
  for (let time = 0; time < 60; time += TICK_SECONDS) {
    const [gate] = play.targets;
    const steer = Math.max(-1, Math.min(1, turn(sled.heading, headingTo(sled, gate)) * 3));
    const event = stepSled(sled, { steer, push: true, brake: false }, TICK_SECONDS, sledWorld);
    if (event) events.push(event);
    if (play.update(TICK_SECONDS, sled)?.type === "done") return { time: play.elapsed, events };
  }
  return { time: Infinity, events, sled };
}

describe("そりのコース", () => {
  for (const [id, { name, seconds }] of Object.entries(COURSES)) {
    it(`${name}は、転ばずに制限時間の8割以内でゴールできる`, () => {
      const { time, events, sled } = run(id);
      assert.ok(time < seconds * 0.8, `${time} ${JSON.stringify(sled && local(sled))}`);
      assert.ok(!events.some(({ type }) => type === "tumble"));
    });
  }

  it("コースの途中のジャンプ台で、そりが跳ぶ", () => {
    const jumps = Object.keys(COURSES).flatMap((id) => run(id).events).filter(({ type }) => type === "jump");
    assert.deepEqual(jumps.map(({ jump }) => jump).sort(), [0, 1, 2]);
    for (const { length } of jumps) assert.ok(length > 1 && length < 12, `${length}`);
  });

  it("出発点、旗、借りる所、返却所は、固い物にふさがれていない", () => {
    const spots = [COUNTER, RESERVED.sledReturn, ...Object.values(COURSES).flatMap(({ points }) => points)].map(at);
    for (const spot of spots) {
      const free = resolvePosition(spot, obstacles, world.bounds);
      assert.ok(Math.hypot(free.x - spot.x, free.z - spot.z) < 0.01, JSON.stringify(local(spot)));
    }
  });
});

describe("そりの進み方", () => {
  const flat = { obstacles: [], bounds: 1000, ramps: [] };
  const steps = (sled, input, seconds, where = flat) => {
    const events = [];
    for (let i = 0; i < seconds / TICK_SECONDS; i++) {
      const event = stepSled(sled, input, TICK_SECONDS, where);
      if (event) events.push(event);
    }
    return events;
  };

  it("下り坂では、こがなくても速くなり、最高速を超えない", () => {
    const sled = createSled(at({ x: -13, z: 0 }), 0);
    steps(sled, STILL, 2, sledWorld);
    assert.ok(sled.speed > 2 && sled.speed <= SLED_MAX, `${sled.speed}`);
  });

  it("どの坂でも、こげば上れるので、ふもとに取り残されない", () => {
    const sled = createSled(at({ x: 0, z: 25 }), Math.PI);
    steps(sled, { ...STILL, push: true }, 20, sledWorld);
    assert.ok(groundAt(sled.x, sled.z) > 8, `${groundAt(sled.x, sled.z)}`);
  });

  it("固い物へ速く当たると転び、すぐ起き上がって、向きを変えて進める", () => {
    const sled = { ...createSled({ x: -200, z: -200 }, 0), speed: 6 };
    const wall = { ...flat, obstacles: [{ x: -200, z: -198, r: 0.5 }] };
    assert.deepEqual(steps(sled, STILL, 0.5, wall).map(({ type }) => type), ["tumble"]);
    steps(sled, STILL, 1.5, wall);
    assert.equal(sled.down, 0);
    steps(sled, { steer: 1, push: false, brake: false }, 1.3, wall);
    const from = { x: sled.x, z: sled.z };
    steps(sled, { ...STILL, push: true }, 2, wall);
    assert.ok(Math.hypot(sled.x - from.x, sled.z - from.z) > 2);
  });

  it("町の車や住人に当たっても、転ばずに止まる", () => {
    const sled = { ...createSled({ x: -200, z: -200 }, 0), speed: 6 };
    const where = { ...flat, movers: [{ x: -200, z: -198, r: 0.5 }] };
    assert.deepEqual(steps(sled, STILL, 1, where), []);
    assert.ok(sled.z < -198.9 && sled.speed < 0.5, `${sled.z} ${sled.speed}`);
  });

  it("どのジャンプ台から最高速で跳んでも、どちらへ曲がっても、エリアの外へ出ない", () => {
    for (const ramp of ramps) {
      for (const steer of [-1, -0.3, 0, 0.3, 1]) {
        const sled = { ...createSled({ x: ramp.x, z: ramp.z }, ramp.heading), speed: SLED_MAX };
        for (let i = 0; i < 1200; i++) {
          stepSled(sled, { steer, push: true, brake: false }, TICK_SECONDS, sledWorld);
          assert.ok(inside(sled) && sledHeight(sled, ramps) < groundAt(sled.x, sled.z) + 4, JSON.stringify(local(sled)));
        }
      }
    }
  });

  it("まっすぐ走り続けても、通路の口からエリアの外へ出ない", () => {
    for (let heading = 0; heading < Math.PI * 2; heading += 0.2) {
      const sled = createSled(at({ x: 0, z: 30 }), heading);
      steps(sled, { ...STILL, push: true }, 40, { ...sledWorld, obstacles: [] });
      assert.ok(inside(sled), JSON.stringify(local(sled)));
    }
  });
});

describe("時間を競う依頼", () => {
  const titles = SLED_MISSIONS.map(({ title }) => title);
  const board = () => new MissionBoard(area.missions, { money: 100, done: {} });
  const player = (p) => ({ x: p.x, z: p.z });
  const accept = (b, title) => {
    b.requested = b.own.find((m) => m.title === title);
    b.update(TICK_SECONDS, player(at(COUNTER)));
  };

  it("そり小屋から受けるもので、順番の依頼にも、開始の光にもならない", () => {
    const b = board();
    assert.deepEqual(b.own.map(({ title }) => title), titles);
    assert.ok(![...b.missions, b.mission].some(({ title }) => titles.includes(title)));
    b.choose(b.own[0]);
    assert.ok(!titles.includes(b.mission.title));
  });

  it("時間切れになっても、お金は減らず、同じ依頼をまた受けられる", () => {
    const b = board();
    accept(b, titles[0]);
    assert.equal(b.update(99, player(at(COUNTER))).type, "failed");
    assert.equal(b.money, 100);
    accept(b, titles[0]);
    assert.equal(b.active, true);
  });

  it("転んでも、お金は減らず、依頼は続く", () => {
    const b = board();
    accept(b, titles[0]);
    b.play.riding = true;
    const start = at(COURSES.easy.points[0]);
    const sled = { ...createSled(start, 0), speed: SLED_MAX };
    const rock = { x: start.x, z: start.z + 1, r: 0.5 };
    let event = null;
    for (let i = 0; i < 60 && event?.type !== "tumble"; i++) event = stepSled(sled, STILL, TICK_SECONDS, { ...sledWorld, obstacles: [rock] });
    assert.equal(event?.type, "tumble");
    b.update(TICK_SECONDS, player(sled));
    assert.deepEqual([b.active, b.money], [true, 100]);
  });

  it("旗を順に通ってゴールすると報酬がもらえ、順番の依頼は進まない", () => {
    const b = board();
    const next = b.mission.title;
    accept(b, titles[1]);
    b.play.riding = true;
    let event = null;
    for (const gate of b.mission.stages[0].targets) event = b.update(1, player(gate));
    assert.deepEqual([event.type, event.earned, b.money, b.mission.title], ["completed", COURSES.fast.reward, 100 + COURSES.fast.reward, next]);
  });

  it("途中で閉じて開き直しても、続きとして見つかる", () => {
    const b = board();
    accept(b, titles[0]);
    const run = { id: "a", title: titles[0], stage: 0, left: [], times: 0, timeLeft: 20, mark: markOf(b.mission), x: center.x, z: center.z };
    const again = board();
    const mission = restorable(again, run, world.bounds);
    assert.ok(mission && missionsOf(again).includes(mission));
    takeUp(again, mission, run);
    assert.equal(again.play.course, "easy");
  });
});

describe("記録", () => {
  const memory = (saved) => {
    let kept = saved;
    return { read: () => kept, write: (value) => (kept = structuredClone(value)) };
  };

  it("壊れた記録は、まだ記録がないものとして読む", () => {
    for (const saved of [null, "x", [], { jumps: 3, times: "a" }, { jumps: { car: ["5", -1, NaN], sled: {} }, times: { easy: 1e9 } }]) {
      assert.deepEqual(readRecords(saved), { jumps: { car: [0, 0, 0], sled: [0, 0, 0] }, times: { easy: 0, fast: 0 } });
    }
  });

  it("跳んだ長さは長いほう、時間は短いほうが残り、開き直しても消えない", () => {
    const drawer = memory(null);
    const book = new SledBook(drawer);
    assert.deepEqual([book.jumped("car", 1, 4), book.jumped("car", 1, 3), book.timed("easy", 12), book.timed("easy", 15), book.timed("easy", 11)],
      [true, false, true, false, true]);
    const { records } = new SledBook(drawer);
    assert.deepEqual([records.jumps.car, records.times.easy], [[0, 4, 0], 11]);
  });
});

/** ゲームと同じように、車の進み方を物理の車体へ渡し、台をひとつ通り抜ける。 */
function driveOver(jump, { speed, offset = 0, seconds = 8, reverse = false }) {
  const physics = new Physics(world.bounds);
  physics.addTerrain(area);
  for (const ramp of ramps) physics.addRamp(ramp);
  physics.setWalls(area.obstacles);
  const ramp = ramps[jump];
  const [sin, cos] = [Math.sin(ramp.heading), Math.cos(ramp.heading)];
  let state = { x: ramp.x - sin * 5 + cos * offset, z: ramp.z - cos * 5 - sin * offset, heading: ramp.heading, speed, steer: 0 };
  const car = new CarBody(physics, state);
  const meter = new JumpMeter(ramps);
  const lengths = [];
  const tick = (input) => {
    if (!car.tumbling) state = collideCar(driveCar(state, input, TICK_SECONDS, speed), area.obstacles, world.bounds);
    car.follow(state);
    physics.step();
    car.settle();
    const { x, z, heading } = car.pose;
    if (car.tumbling) state = { ...state, x, z, heading, speed: 0 };
    else if (Math.hypot(x - state.x, z - state.z) > 0.02) state = { ...state, x, z, speed: state.speed * 0.85 };
    const landed = meter.update(TICK_SECONDS, state, car.grounded && !car.tumbling);
    if (landed) lengths.push(landed);
    assert.ok(inside(car.body.translation(), 44) && car.body.translation().y > 0, JSON.stringify(local(car.body.translation())));
  };
  for (let i = 0; i < 1.5 / TICK_SECONDS; i++) tick({ forward: true });
  // 着地のあとは、ブレーキで止まる
  for (let i = 0; i < seconds / TICK_SECONDS; i++) tick({ brake: true });
  if (car.stuck) car.right();
  const before = { x: state.x, z: state.z };
  for (let i = 0; i < 2 / TICK_SECONDS; i++) tick(reverse ? { back: true } : { forward: true });
  return { car, lengths, moved: Math.hypot(state.x - before.x, state.z - before.z) };
}

describe("車のジャンプ", () => {
  it("3つのジャンプ台は、どれも空けてある場所に収まる", () => {
    assert.equal(RAMP_PLACES.mountain.length, 3);
    ramps.forEach(({ x, z, heading, width, length }, i) => {
      const middle = { x: x + (Math.sin(heading) * length) / 2, z: z + (Math.cos(heading) * length) / 2 };
      const spot = at(RESERVED.sledJumps[i]);
      assert.ok(Math.hypot(middle.x - spot.x, middle.z - spot.z) < 0.01);
      assert.ok(Math.hypot(width / 2, length / 2) <= RESERVED.sledJumps[i].r);
    });
  });

  for (const jump of [0, 1, 2]) {
    it(`${jump + 1}番目の台で跳ぶと長さが測れて、エリアの中に下り、また走り出せる`, () => {
      for (const speed of [7, MAX_SPEED, TURBO_SPEED]) {
        const forward = driveOver(jump, { speed });
        assert.deepEqual(forward.lengths.map((l) => l.jump), [jump], `${speed}`);
        assert.ok(forward.lengths[0].length > 1 && forward.lengths[0].length < 20, `${forward.lengths[0].length}`);
        assert.equal(forward.car.tumbling, false);
        assert.ok(Math.max(forward.moved, driveOver(jump, { speed, reverse: true }).moved) > 1, `${speed} ${forward.moved}`);
      }
    });

    it(`${jump + 1}番目の台に斜めに外れて乗り上げても、起こして走り出せる`, () => {
      for (const offset of [-1, -0.7, 0.7, 1]) {
        const result = driveOver(jump, { speed: TURBO_SPEED, offset });
        const moved = Math.max(result.moved, driveOver(jump, { speed: TURBO_SPEED, offset, reverse: true }).moved);
        assert.equal(result.car.tumbling, false, `${offset}`);
        assert.ok(moved > 1, `${offset} ${moved}`);
      }
    });
  }

  it("台を通らずに走っても、跳んだとは数えない", () => {
    const meter = new JumpMeter(ramps);
    for (let i = 0; i < 100; i++) assert.equal(meter.update(TICK_SECONDS, at({ x: 20, z: i * 0.1 }), i % 7 > 0), null);
  });
});
