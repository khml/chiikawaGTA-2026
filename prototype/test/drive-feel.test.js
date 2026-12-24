import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { roadHelp, steerOf } from "../src/drive-feel.ts";
import { ROAD_WIDTH } from "../src/layout.ts";
import { drivingInput } from "../src/touch.js";
import { driveCar, MAX_SPEED } from "../src/vehicle.ts";
import { createWorld } from "../src/world.ts";

const DT = 1 / 60;
const world = createWorld(Object.values(AREAS));
const meadow = world.areas.find((area) => area.id === "meadow");
const lines = meadow.roads.map(({ points }) => points);
const still = { x: 0, z: 0, heading: 0, speed: 0, steer: 0 };

function drive(car, held, seconds) {
  for (let t = 0; t < seconds; t += DT) car = driveCar(car, drivingInput(held), DT);
  return car;
}

test("前へ倒した指が横へ少しずれても、そのままハンドルにするより進む向きがずれない", () => {
  for (const x of [0.05, 0.15, 0.25]) {
    const cruising = { ...still, speed: MAX_SPEED };
    const straight = drive(cruising, { stick: { x, y: -0.95 } }, 1);
    let before = cruising;
    for (let t = 0; t < 1; t += DT) before = driveCar(before, { forward: true, steer: -x }, DT);
    assert.ok(Math.abs(straight.heading) < Math.abs(before.heading) * 0.6, `横に${x}: ${straight.heading} ${before.heading}`);
  }
});

test("横へいっぱいに倒すと、これまでと同じだけハンドルが切れる", () => {
  assert.equal(steerOf(1), -1);
  assert.equal(steerOf(-1), 1);
});

test("倒した量に合わせて、出る速さが変わる", () => {
  const speeds = [0.3, 0.5, 0.7, 1].map((tilt) => drive(still, { stick: { x: 0, y: -tilt } }, 5).speed);
  for (let i = 1; i < speeds.length; i++) assert.ok(speeds[i] > speeds[i - 1] + 0.5, speeds.join());
  assert.equal(speeds.at(-1), MAX_SPEED);
});

test("大きく曲がる間は自然に遅くなり、まっすぐに戻すと最高速まで戻る", () => {
  const turning = drive({ ...still, speed: MAX_SPEED }, { stick: { x: 1, y: 0 } }, 1.5);
  assert.ok(turning.speed < MAX_SPEED * 0.6);
  assert.equal(drive(turning, { stick: { x: 0, y: -1 } }, 3).speed, MAX_SPEED);
});

test("アクセルのボタンとキーでは、速さの上限もハンドルも変わらない", () => {
  assert.equal(drive(still, { gas: true }, 5).speed, MAX_SPEED);
  assert.equal(drive(still, { gas: true, stick: { x: 1, y: 0 } }, 5).speed, MAX_SPEED);
  assert.deepEqual(drivingInput({ forward: true, left: true }, () => 1), { forward: true, left: true, back: false, steer: undefined, pace: undefined });
});

test("道に沿って走る間は道の向きへ軽く戻し、曲がろうとしている間と、道から離れた所では助けない", () => {
  const road = [[{ x: 0, z: -20 }, { x: 0, z: 20 }]];
  const drifting = { x: 0.5, z: 0, heading: 0.2 };
  assert.ok(roadHelp(drifting, road, 0) < 0);
  assert.ok(roadHelp({ ...drifting, heading: Math.PI + 0.2 }, road, 0) < 0, "逆向きに走っても同じ");
  assert.equal(roadHelp(drifting, road, 0.4), 0);
  assert.equal(roadHelp({ ...drifting, x: 6 }, road, 0), 0);
  assert.equal(roadHelp({ ...drifting, heading: 1.2 }, road, 0), 0);
});

/** 道の線の少し先へスティックを倒し続けて、終わりまで走る。返すのは、道の端からいちばんはみ出した距離。 */
function followed(route) {
  const heading = Math.atan2(route[1].x - route[0].x, route[1].z - route[0].z);
  let car = { ...still, ...route[0], heading };
  let [at, widest] = [0, 0];
  for (let t = 0; t < 60 && at < route.length - 1; t += DT) {
    while (at < route.length - 1 && Math.hypot(route[at].x - car.x, route[at].z - car.z) < 4.5) at++;
    const off = Math.atan2(route[at].x - car.x, route[at].z - car.z) - car.heading;
    const x = Math.max(-1, Math.min(1, -1.4 * Math.sin(off)));
    car = driveCar(car, drivingInput({ stick: { x, y: -Math.sqrt(1 - x * x) } }, (x) => roadHelp(car, lines, x)), DT);
    widest = Math.max(widest, meadow.distanceToRoad(car) - ROAD_WIDTH / 2);
  }
  assert.equal(at, route.length - 1, "終わりまで走れる");
  return widest;
}

test("スティックだけで、草原の角を道からはみ出さずに曲がれる", () => {
  let corners = 0;
  for (const first of meadow.roads) {
    for (const second of meadow.roads) {
      for (const [from, by] of [[first.from, first.to], [first.to, first.from]]) {
        const to = second.from === by ? second.to : second.to === by ? second.from : null;
        if (!to || second === first) continue;
        const gap = followed([...meadow.roadBetween(from, by), ...meadow.roadBetween(by, to).slice(1)]);
        assert.ok(gap <= 0, `${from}→${by}→${to} で${gap.toFixed(2)}mはみ出す`);
        corners++;
      }
    }
  }
  assert.ok(corners > 20, `${corners}か所`);
});
