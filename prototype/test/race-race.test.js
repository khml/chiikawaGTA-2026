import test from "node:test";
import assert from "node:assert/strict";
import { COURSES, createCourse } from "../src/race/course.ts";
import { COUNTDOWN, createRace, LAPS, lapOf, rankOf, ranking, stepRace } from "../src/race/race.ts";
import { rivalInput, TEMPERS } from "../src/race/rival.ts";

const course = createCourse(COURSES[0]);
const idle = Array.from({ length: 4 }, () => ({ steer: 0 }));
const STEP = 1 / 60;
const run = (race, inputs, seconds) => {
  for (let t = 0; t < seconds; t += STEP) race = stepRace(race, inputs(race), STEP);
  return race;
};

test("合図が終わるまで、どの車も動かない", () => {
  const before = createRace(course, 4);
  const during = run(before, () => idle, COUNTDOWN - 0.2);
  assert.deepEqual(during.racers, before.racers);
  assert.equal(during.time, 0);
  assert.ok(run(during, () => idle, 1).racers[0].kart.speed > 0);
});

test("人の車は最後尾から始まる", () => {
  const race = createRace(course, 4);
  assert.equal(rankOf(race, 0), 4);
  assert.equal(lapOf(race, race.racers[0]), 1);
});

test("近道をしても、周回の距離には数えない", () => {
  const race = run(createRace(course, 1), () => idle, COUNTDOWN);
  const far = course.at(race.racers[0].s + course.length / 2);
  race.racers[0].kart = { ...race.racers[0].kart, x: far.x, z: far.z };
  const after = stepRace(race, idle, STEP);
  assert.equal(after.racers[0].distance, race.racers[0].distance);
});

for (const def of COURSES) {
  test(`${def.name}で、相手の3台は道を外れず3周してゴールし、順位が時間の順になる`, () => {
    const track = createCourse(def);
    let off = 0;
    const race = run(createRace(track, 3), (now) => now.racers.map((racer, i) => {
      if (Math.abs(track.locate(racer.kart.x, racer.kart.z).side) > track.half) off++;
      return rivalInput(racer.kart, track, TEMPERS[i]);
    }), 150);
    assert.equal(off, 0);
    assert.ok(race.racers.every((racer) => racer.finished && lapOf(race, racer) === LAPS));
    const times = ranking(race).map((i) => race.racers[i].finished);
    assert.deepEqual(times, [...times].sort((a, b) => a - b));
  });
}
