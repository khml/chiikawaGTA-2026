import assert from "node:assert/strict";
import { test } from "node:test";
import { Object3D } from "three";
import { Between, COARSE_TICK_SECONDS, finely, Ticker, TICK_SECONDS } from "../src/ticks.ts";
import { driveCar, MAX_SPEED } from "../src/vehicle.ts";

for (const fps of [15, 20, 45, 60, 120, 144]) {
  test(`1秒に${fps}回描いても、10秒でゲームは10秒進む`, () => {
    const ticker = new Ticker();
    let ticks = 0;
    for (let i = 0; i < fps * 10; i++) ticks += ticker.take(1 / fps);
    assert.ok(Math.abs(ticks * TICK_SECONDS - 10) <= TICK_SECONDS * 1.01, `${ticks}`);
  });
}

test("タブを離れて戻っても、空いた時間を一度に進めない", () => {
  const ticker = new Ticker();
  assert.ok(ticker.take(30) <= 4);
  assert.equal(ticker.take(TICK_SECONDS), 1);
});

test("1秒に15回より少なくしか描けないとき、間隔がばらついても、1コマに描かれる動きはそろう", () => {
  const ticker = new Ticker();
  ticker.take(0.03);
  const moved = [0.08, 0.4, 0.24, 0.26, 0.1, 0.35, 0.25].map((seconds) => {
    const before = ticker.progress;
    return ticker.take(seconds) + ticker.progress - before;
  });
  for (const ticks of moved) assert.ok(Math.abs(ticks - 4) < 1e-9, `${moved}`);
});

test("1コマが0.05秒から0.4秒の間でばらついても、描かれる動きは止まらず、飛ばない", () => {
  const ticker = new Ticker();
  const lengths = [0.05, 0.4, 0.06, 0.07, 0.25, 0.05, 0.05, 0.3, 0.09, 0.051, 0.39, 0.066];
  for (let i = 0; i < 600; i++) {
    const before = ticker.progress;
    const ticks = ticker.take(lengths[(i * 7) % lengths.length]) + ticker.progress - before;
    // 0.05秒はちょうど3刻み。遅いコマも、その2倍までは進まない
    assert.ok(ticks > 3 - 1e-6 && ticks < 5, `${i}コマ目 ${ticks}`);
  }
});

test("進める刻みに上限を付けると、遅れた分を次へ持ち越さない", () => {
  const ticker = new Ticker();
  assert.equal(ticker.take(0.2, 2), 2);
  assert.equal(ticker.take(TICK_SECONDS), 1);
});

test("刻みの間では、前と今の間の姿を描き、描いた後は今の姿に戻る", () => {
  const [object, between] = [new Object3D(), new Between()];
  between.remember([object]);
  object.position.x = 1;
  object.rotation.y = 1;
  between.show(0.25);
  assert.ok(Math.abs(object.position.x - 0.25) < 1e-9);
  assert.ok(Math.abs(object.rotation.y - 0.25) < 1e-9);
  between.restore();
  assert.equal(object.position.x, 1);
  assert.ok(Math.abs(object.rotation.y - 1) < 1e-9);
});

test("別の場所へ移した物は、途中を描かない", () => {
  const [object, between] = [new Object3D(), new Between()];
  between.remember([object]);
  object.position.x = 50;
  between.show(0.5);
  assert.equal(object.position.x, 50);
});

/** 画面と同じく、刻みごとに車を進め、刻みの間を補って描いたときの、1コマごとの車の動き（m）。 */
function drawnMoves(frames) {
  const [object, ticker, between] = [new Object3D(), new Ticker(), new Between()];
  let car = { x: 0, z: 0, heading: 0, speed: MAX_SPEED, steer: 0 };
  const draw = (seconds) => {
    for (let ticks = ticker.take(seconds); ticks > 0; ticks--) {
      between.remember([object]);
      car = driveCar(car, { forward: true }, TICK_SECONDS);
      object.position.set(car.x, 0, car.z);
    }
    between.show(ticker.progress);
    const drawn = object.position.z;
    between.restore();
    return drawn;
  };
  // 走り出しの1刻みは前の姿がないので、数えない
  let last = draw(0.04);
  return frames.map((seconds) => {
    const drawn = draw(seconds);
    const moved = drawn - last;
    last = drawn;
    return moved;
  });
}

for (const [name, frames] of [
  ["交互", [1 / 30, 1 / 60]],
  ["2コマずつ", [1 / 30, 1 / 30, 1 / 60, 1 / 60]],
  ["不規則", [1 / 30, 1 / 60, 1 / 60, 1 / 60, 1 / 30, 1 / 30, 1 / 60, 1 / 30, 1 / 30, 1 / 30, 1 / 60]],
]) {
  test(`30分の1秒と60分の1秒のコマが${name}に来ても、描かれる車はコマの長さに比例して進む`, () => {
    const seconds = Array.from({ length: 300 }, (_, i) => frames[i % frames.length]);
    drawnMoves(seconds).forEach((moved, i) => {
      assert.ok(Math.abs(moved - MAX_SPEED * seconds[i]) < 1e-4, `${i}コマ目 ${moved}m（${seconds[i]}秒）`);
    });
  });
}

test("粗い刻みでも、1秒に15回以上描ければ、ゲームの速さは変わらない", () => {
  for (const fps of [15, 20, 28, 45, 60, 120]) {
    const ticker = new Ticker();
    ticker.seconds = COARSE_TICK_SECONDS;
    let ticks = 0;
    for (let i = 0; i < fps * 10; i++) ticks += ticker.take(1 / fps);
    assert.ok(Math.abs(ticks * COARSE_TICK_SECONDS - 10) <= COARSE_TICK_SECONDS * 1.01, `${fps} ${ticks}`);
  }
});

test("粗い刻みでは、1コマの計算は、1秒に30回描ければ1回、どんなに遅くても2回まで", () => {
  const most = (fps) => {
    const ticker = new Ticker();
    ticker.seconds = COARSE_TICK_SECONDS;
    return Math.max(...Array.from({ length: 100 }, () => ticker.take(1 / fps)));
  };
  assert.deepEqual([60, 30, 5].map(most), [1, 1, 2]);
});

test("刻みの長さを途中で替えても、描く姿は前と今の刻みの間に収まる", () => {
  const ticker = new Ticker();
  ticker.seconds = COARSE_TICK_SECONDS;
  ticker.take(0.03);
  ticker.seconds = TICK_SECONDS;
  assert.ok(ticker.progress <= 1);
  assert.equal(ticker.take(0.01), 2);
});

test("粗い刻みで車を走らせても、いつもの刻みとほとんど同じ所に着く", () => {
  const drive = (tick) => {
    let car = { x: 0, z: 0, heading: 0, speed: 0, steer: 0 };
    for (let i = 0; i < Math.round(4 / tick); i++) car = driveCar(car, { forward: true, left: i * tick >= 2 }, tick);
    return car;
  };
  const [fine, coarse] = [drive(TICK_SECONDS), drive(COARSE_TICK_SECONDS)];
  assert.ok(Math.hypot(fine.x - coarse.x, fine.z - coarse.z) < 0.6, `${JSON.stringify([fine, coarse])}`);
});

test("細かく分けた長さの合計は、もとの刻みと同じで、始めの1回だけに印が付く", () => {
  for (const [tick, firsts] of [[TICK_SECONDS, [true]], [COARSE_TICK_SECONDS, [true, false]]]) {
    const calls = [];
    finely(tick, (part, first) => calls.push([part, first]));
    assert.ok(Math.abs(calls.reduce((sum, [part]) => sum + part, 0) - tick) < 1e-9);
    assert.ok(calls.every(([part]) => part <= TICK_SECONDS + 1e-9));
    assert.deepEqual(calls.map(([, first]) => first), firsts);
  }
});
