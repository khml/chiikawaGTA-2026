import assert from "node:assert/strict";
import test from "node:test";
import { CYCLE_SECONDS, DayClock, DAWN_TIME, DUSK_TIME, mixAt, nightAt, NIGHT_TIME, TOGGLE_SECONDS } from "../src/daytime.ts";

const run = (clock, seconds) => {
  const events = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    const event = clock.update(1 / 60);
    if (event) events.push(event);
  }
  return events;
};

test("一日は約8分で、昼のほうが夜より長い", () => {
  assert.equal(CYCLE_SECONDS, 480);
  assert.ok(DUSK_TIME > DAWN_TIME - NIGHT_TIME);
  assert.equal(nightAt(CYCLE_SECONDS + NIGHT_TIME), nightAt(NIGHT_TIME));
});

test("始まりは昼", () => {
  assert.equal(new DayClock().night, 0);
});

test("夕方と明け方は、急に変わる所がなく移り変わる", () => {
  let previous = nightAt(0);
  for (let t = 0; t <= CYCLE_SECONDS * 2; t += 1 / 60) {
    const night = nightAt(t);
    assert.ok(night >= 0 && night <= 1 && Math.abs(night - previous) < 0.001, `${t}秒`);
    previous = night;
  }
});

test("放っておくと夜になって朝に戻り、それぞれ一度だけ知らせる", () => {
  const clock = new DayClock();
  assert.deepEqual(run(clock, NIGHT_TIME), ["nightfall"]);
  assert.equal(clock.night, 1);
  assert.deepEqual(run(clock, CYCLE_SECONDS - NIGHT_TIME), ["daybreak"]);
  assert.ok(clock.night < 0.001);
});

test("切り替えると1〜2秒でなめらかに昼と夜を行き来し、その後は移った先の時間が流れる", () => {
  assert.ok(TOGGLE_SECONDS >= 1 && TOGGLE_SECONDS <= 2);
  const clock = new DayClock();
  clock.toggle();
  let previous = clock.night;
  for (let i = 0; i < 60 * TOGGLE_SECONDS + 1; i++) {
    clock.update(1 / 60);
    assert.ok(clock.night >= previous && clock.night - previous < 0.03);
    previous = clock.night;
  }
  assert.equal(clock.night, 1);
  clock.toggle();
  assert.deepEqual(run(clock, TOGGLE_SECONDS + 0.1), ["daybreak"]);
  assert.equal(clock.night, 0);
  assert.equal(nightAt(clock.time), 0);
});

test("切り替えの途中でもう一度押すと、見た目が飛ばずに引き返す", () => {
  const clock = new DayClock();
  clock.toggle();
  run(clock, 0.6);
  const halfway = clock.night;
  clock.toggle();
  clock.update(1 / 60);
  assert.ok(Math.abs(clock.night - halfway) < 0.01);
  run(clock, TOGGLE_SECONDS);
  assert.equal(clock.night, 0);
});

test("時刻を指定すると、知らせを出さずにその時刻の見た目になる", () => {
  const clock = new DayClock();
  clock.set(NIGHT_TIME);
  assert.equal(clock.night, 1);
  assert.equal(clock.update(1 / 60), null);
});

test("色は、昼から夕焼けを通って夜へ移る", () => {
  assert.deepEqual(mixAt(0), ["day", "dusk", 0]);
  assert.deepEqual(mixAt(0.5), ["dusk", "night", 0]);
  assert.deepEqual(mixAt(1), ["dusk", "night", 1]);
});

test("夜を止めている間は、どれだけ待っても朝にならず、切り替えもできない", () => {
  const clock = new DayClock();
  clock.set(DAWN_TIME - 1);
  clock.holdNight(true);
  clock.toggle();
  assert.deepEqual(run(clock, CYCLE_SECONDS), []);
  assert.equal(clock.night, 1);
});

test("明け方の薄暗いうちに夜を止めると、すっかり夜になる", () => {
  const clock = new DayClock();
  clock.set(DAWN_TIME + 10);
  clock.holdNight(true);
  run(clock, TOGGLE_SECONDS + 0.1);
  assert.equal(clock.night, 1);
});

test("止めるのをやめると、時間が流れて朝になり、切り替えもできる", () => {
  const clock = new DayClock();
  clock.set(NIGHT_TIME);
  clock.holdNight(true);
  run(clock, 1);
  clock.holdNight(false);
  assert.deepEqual(run(clock, CYCLE_SECONDS - NIGHT_TIME), ["daybreak"]);
  clock.toggle();
  assert.deepEqual(run(clock, TOGGLE_SECONDS + 0.1), ["nightfall"]);
});
