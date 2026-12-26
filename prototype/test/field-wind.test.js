import assert from "node:assert/strict";
import { test } from "node:test";
import { SAIL_EASE, SAIL_SPEEDS, Windmill } from "../src/areas/field/wind.ts";
import { WEATHERS } from "../src/weather.ts";

const STEP = 0.05;

/** seconds の間の速さ。 */
function speeds(windmill, weather, seconds) {
  return Array.from({ length: seconds / STEP }, () => {
    windmill.update(STEP, weather);
    return windmill.speed;
  });
}
const mean = (values) => values.reduce((a, b) => a + b) / values.length;

test("風車は、雨の日がいちばん速く、くもり、はれ、ゆきの順に遅くなる", () => {
  const settled = WEATHERS.map((weather) => {
    const windmill = new Windmill();
    speeds(windmill, weather, 60);
    return [weather, mean(speeds(windmill, weather, 300))];
  }).sort((a, b) => b[1] - a[1]).map(([weather]) => weather);
  assert.deepEqual(settled, ["rain", "cloudy", "sunny", "snow"]);
});

test("同じ天気でも、風の強弱で速さが変わる", () => {
  const values = speeds(new Windmill(), "sunny", 120);
  assert.ok(Math.max(...values) - Math.min(...values) > SAIL_SPEEDS.sunny * 0.2);
});

test("天気が急に変わっても、速さはなめらかに変わり、止まったり逆に回ったりしない", () => {
  const windmill = new Windmill();
  let before = windmill.speed;
  for (const weather of ["sunny", "rain", "snow", "rain", "sunny"]) {
    for (const speed of speeds(windmill, weather, 40)) {
      assert.ok(Math.abs(speed - before) <= SAIL_EASE * STEP + 1e-9);
      assert.ok(speed > 0);
      before = speed;
    }
  }
});
