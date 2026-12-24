import assert from "node:assert/strict";
import { test } from "node:test";
import { TOWN_HALF, viewStretch } from "../src/layout.js";
import { remarksFor, RESIDENT_VOICES } from "../src/voices.ts";
import { speechOf } from "../src/villagers.ts";
import { driveCar, MAX_SPEED } from "../src/vehicle.ts";
import {
  dropAt, dropCount, FADE_SECONDS, FIRST_SPELL, gripOf, nextWeather, seasonOfDate, SEASONS, skyLook, SPELLS,
  WeatherCycle, WEATHERS,
} from "../src/weather.ts";

const run = (cycle, seconds, season = "summer") => {
  for (let t = 0; t < seconds; t++) cycle.update(1, season);
};
/** 決まった順に値を返す乱数。 */
const dice = (...values) => () => values.shift() ?? 0;

test("季節は日付の月で決まり、3月から春、6月から夏、9月から秋、12月から冬になる", () => {
  const of = (month) => seasonOfDate(new Date(2026, month - 1, 15));
  assert.deepEqual([3, 5, 6, 8, 9, 11, 12, 2].map(of),
    ["spring", "spring", "summer", "summer", "autumn", "autumn", "winter", "winter"]);
});

test("雨や雪の前と後には、必ずくもりになる", () => {
  for (const weather of ["sunny", "rain", "snow"]) assert.equal(nextWeather(weather, "winter", () => 0), "cloudy");
});

test("雪が降るのは冬だけで、ほかの季節に降るのは雨になる", () => {
  assert.equal(nextWeather("cloudy", "winter", () => 0), "snow");
  for (const season of ["spring", "summer", "autumn"]) assert.equal(nextWeather("cloudy", season, () => 0), "rain");
  assert.equal(nextWeather("cloudy", "winter", dice(0, 0.9)), "rain");
  assert.equal(nextWeather("cloudy", "winter", () => 0.9), "sunny");
});

test("始めは晴れで、決まった時間のあと、くもりを経て雨になる", () => {
  const cycle = new WeatherCycle(() => 0);
  run(cycle, FIRST_SPELL - 1);
  assert.equal(cycle.weather, "sunny");
  run(cycle, 1);
  assert.equal(cycle.weather, "cloudy");
  run(cycle, SPELLS.cloudy[0]);
  assert.equal(cycle.weather, "rain");
  assert.equal(cycle.rain, 1 / FADE_SECONDS);
});

test("降る前に雲が増え、降り方は少しずつ強くなる", () => {
  const cycle = new WeatherCycle(() => 0);
  run(cycle, FIRST_SPELL + 20);
  assert.ok(cycle.cloud > 0.5);
  assert.equal(cycle.rain, 0);
  run(cycle, SPELLS.cloudy[0] - 20 + 5);
  assert.ok(cycle.rain > 0 && cycle.rain < 1);
});

test("雨で水たまりができ、雪は積もり、やんだあとは時間をかけて消える", () => {
  for (const [weather, amount, season] of [["rain", "wet", "summer"], ["snow", "cover", "winter"]]) {
    const cycle = new WeatherCycle(() => 0.5);
    cycle.set(weather);
    cycle.held = false;
    cycle.weather = "cloudy";
    run(cycle, 20, season);
    assert.ok(cycle[amount] > 0 && cycle[amount] < 1, `${amount}は少し残る`);
    run(cycle, 120, season);
    if (cycle.weather === "cloudy" || cycle.weather === "sunny") assert.equal(cycle[amount], 0);
  }
});

test("晴れ、くもり、雨の日と、冬でない季節には、地面に雪が積もらない", () => {
  for (const season of ["spring", "summer", "autumn", "winter"]) {
    for (const weather of ["sunny", "cloudy", "rain"]) {
      const cycle = new WeatherCycle(() => 0);
      cycle.set(weather);
      assert.equal(cycle.cover, 0, `${season} ${weather}を選んだ直後`);
    }
    if (season === "winter") continue;
    const cycle = new WeatherCycle(() => 0);
    for (let i = 0; i < 1200; i++) {
      run(cycle, 1, season);
      assert.equal(cycle.cover, 0, `${season} ${i}秒 ${cycle.weather}`);
    }
  }
});

test("天気を決めると、すぐその見た目になり、戻すまで変わらない", () => {
  const cycle = new WeatherCycle(() => 0);
  cycle.set("snow");
  assert.deepEqual([cycle.cloud, cycle.snow, cycle.cover, cycle.rain], [1, 1, 1, 0]);
  run(cycle, 3600, "winter");
  assert.equal(cycle.weather, "snow");
  cycle.set(null);
  run(cycle, FIRST_SPELL, "winter");
  assert.equal(cycle.weather, "cloudy");
});

test("冬でない季節に替えると、ひとりでに降っていた雪はやむ", () => {
  const cycle = new WeatherCycle(() => 0);
  cycle.weather = "snow";
  cycle.update(1, "summer");
  assert.equal(cycle.weather, "cloudy");
});

test("雨と雪の日は車が止まりにくくなるが、止まる距離の伸びは1割までになる", () => {
  const stop = (grip, input) => {
    let car = { x: 0, z: 0, heading: 0, speed: MAX_SPEED, steer: 0 };
    while (car.speed > 0) car = driveCar(car, input, 1 / 600, MAX_SPEED, {}, grip);
    return car.z;
  };
  const dry = gripOf({ rain: 0, snow: 0 });
  assert.equal(dry, 1);
  for (const weather of [{ rain: 1, snow: 0 }, { rain: 0, snow: 1 }]) {
    for (const input of [{ brake: true }, { back: true }, {}]) {
      const ratio = stop(gripOf(weather), input) / stop(dry, input);
      assert.ok(ratio > 1.05 && ratio <= 1.1, `${ratio}`);
    }
  }
});

test("晴れの昼夜の色は変えず、雨の夜は雨の昼より暗くしない", () => {
  assert.deepEqual(skyLook({ cloud: 0, rain: 0, snow: 0 }, 0), { grey: 0, light: 1, sun: 1, near: 34 * viewStretch(TOWN_HALF), far: 120 * viewStretch(TOWN_HALF) });
  const rain = { cloud: 1, rain: 1, snow: 0 };
  assert.ok(skyLook(rain, 1).light > skyLook(rain, 0).light);
  assert.ok(skyLook(rain, 1).light > 0.9);
});

test("雨粒や雪の数は、遅い機器ほど減り、多くても400になる", () => {
  const counts = [0, 1, 2, 3].map((level) => dropCount(level, 1));
  assert.deepEqual(counts, [...counts].sort((a, b) => b - a));
  assert.equal(counts[0], 400);
  assert.equal(dropCount(0, 0), 0);
});

test("雨粒は視点のまわりにだけ降り、視点が少し動いても町の同じ場所に残る", () => {
  const fall = { width: 18, height: 9, speed: 11, sway: 0 };
  for (let i = 0; i < 400; i++) {
    const p = dropAt(i, 12.3, { x: 40, z: -25 }, fall);
    assert.ok(Math.abs(p.x - 40) <= 9 && Math.abs(p.z + 25) <= 9 && p.y >= 0 && p.y <= 9);
  }
  const inside = [...Array(400).keys()].filter((i) => Math.abs(dropAt(i, 0, { x: 0, z: 0 }, fall).x) < 8);
  for (const i of inside) assert.ok(Math.abs(dropAt(i, 0, { x: 0.5, z: 0 }, fall).x - dropAt(i, 0, { x: 0, z: 0 }, fall).x) < 1e-9);
});

test("天気と季節の一言は、どれも13文字以内になる", () => {
  for (const weather of WEATHERS) {
    for (const season of SEASONS) {
      for (const who of [undefined, ...Object.keys(RESIDENT_VOICES)]) {
        for (const line of remarksFor(who, { weather, season })) assert.ok(line.length <= 13, line);
      }
    }
  }
});

test("本屋は雨の日に、雨をよろこばず、店じまいの話と合う言葉を話す", () => {
  assert.equal(remarksFor("bookseller", { weather: "rain", season: "summer" })[0], "今日は早じまいかな");
});

test("歩く住人は、あいさつと1回おきの話で、天気と季節の一言を話す", () => {
  const state = { remarks: ["雨だね", "春だね"], talking: true, greeting: 0 };
  const said = [1, 2, 3, 4].map((talks) => speechOf({ ...state, talks }, 0, ["一", "二", "三"]));
  assert.deepEqual(said, ["二", "雨だね", "一", "春だね"]);
  assert.equal(speechOf({ ...state, talking: false, greeting: 1 }, 0, ["一"]), "雨だね");
});

test("持ち場の住人は、専用のせりふを一回り話してから、天気の一言をはさむ", () => {
  const state = { remarks: ["雨だね", "春だね"], talking: true, greeting: 0, post: { face: 0 } };
  const said = [2, 4].map((talks) => speechOf({ ...state, talks }, 0, ["一", "二", "三"]));
  assert.deepEqual(said, ["三", "春だね"]);
  assert.equal(speechOf({ ...state, talking: false, greeting: 1 }, 0, ["一"], { greeting: "どうぞ" }), "どうぞ");
});
