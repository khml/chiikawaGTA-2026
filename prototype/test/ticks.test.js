import assert from "node:assert/strict";
import { test } from "node:test";
import { Object3D } from "three";
import { Between, Ticker, TICK_SECONDS } from "../src/ticks.ts";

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
