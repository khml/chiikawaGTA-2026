import assert from "node:assert/strict";
import { test } from "node:test";
import { CELL, HEDGE_HEIGHT, insideMaze, MAZE_COLUMNS, MAZE_ROWS, mazeAt, MazeBook, MazeRun, WALL } from "../src/areas/field/maze.ts";
import { openDrawer } from "../src/drawer.ts";
import { BODY_RADIUS, resolvePosition, square } from "../src/movement.ts";

const maze = mazeAt({ x: 11, z: 25 });
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** from から体の幅のまま歩いて届く点と、そこまでの道順。 */
function walk(from, area) {
  const step = 0.2;
  const open = (p) => gap(p, resolvePosition(p, maze.walls, [square(100)], BODY_RADIUS)) < 1e-6;
  const key = ({ x, z }) => `${Math.round((x - from.x) / step)},${Math.round((z - from.z) / step)}`;
  const seen = new Map([[key(from), [from]]]);
  const queue = [from];
  for (let n = 0; n < queue.length; n++) {
    const p = queue[n];
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const q = { x: p.x + dx, z: p.z + dz };
      if (seen.has(key(q)) || !open(q) || !area(q)) continue;
      seen.set(key(q), [...seen.get(key(p)), q]);
      queue.push(q);
    }
  }
  return { points: queue, pathTo: (to) => queue.filter((p) => gap(p, to) < step).map((p) => seen.get(key(p)))[0] };
}

const inside = (p) => insideMaze(maze, p) || gap(p, maze.entrance.outside) < 1.5 || gap(p, maze.exit.outside) < 1.5;

test("迷路は、外へ回らずに、入口から出口まで歩いて抜けられる", () => {
  assert.ok(walk(maze.entrance.outside, inside).pathTo(maze.exit.outside));
});

test("迷路のどの升も、入口から歩いて届き、行き止まりに閉じ込められる所がない", () => {
  const { points } = walk(maze.entrance.outside, inside);
  for (let c = 0; c < MAZE_COLUMNS; c++) {
    for (let r = 0; r < MAZE_ROWS; r++) {
      const middle = { x: maze.rect.minX + (c + 0.5) * CELL, z: maze.rect.minZ + (r + 0.5) * CELL };
      assert.ok(points.some((p) => gap(p, middle) < 0.3), `${c},${r}`);
    }
  }
});

test("通路は1.8m以上あり、垣根は視点をさえぎらない低さ", () => {
  assert.ok(CELL - WALL >= 1.8);
  assert.ok(HEDGE_HEIGHT <= 0.9);
});

test("「外へ出る」の行き先は、迷路の外の、何にも重ならない所", () => {
  const { outside } = maze.entrance;
  assert.ok(!insideMaze(maze, outside));
  assert.deepEqual(resolvePosition(outside, maze.walls, [square(100)]), outside);
});

/** 道順をたどりながら、毎回 0.1 秒を進める。 */
function follow(run, path) {
  return path.map((p) => run.update(0.1, p)).filter(Boolean);
}

test("入口から入って出口から出ると、かかった時間が分かる", () => {
  const run = new MazeRun(maze);
  const through = walk(maze.entrance.outside, inside).pathTo(maze.exit.outside);
  const events = follow(run, through);
  assert.deepEqual(events.map(({ type }) => type), ["start", "finish"]);
  const walked = through.filter((p) => insideMaze(maze, p)).length * 0.1;
  assert.ok(Math.abs(events[1].seconds - walked) < 0.25, `${events[1].seconds} ${walked}`);
});

test("入口へ引き返すと、記録にならない", () => {
  const run = new MazeRun(maze);
  const { outside, at } = maze.entrance;
  const events = follow(run, [outside, { x: at.x + 0.5, z: at.z }, outside]);
  assert.deepEqual(events.map(({ type }) => type), ["start", "left"]);
});

test("出口から入って出口から出ても、時間は測らない", () => {
  const run = new MazeRun(maze);
  const { outside, at } = maze.exit;
  assert.deepEqual(follow(run, [outside, { x: at.x - 0.5, z: at.z }, outside]), []);
});

test("途中でやめたあとは、出口の近くへ出ても記録にならない", () => {
  const run = new MazeRun(maze);
  const { outside, at } = maze.entrance;
  follow(run, [outside, { x: at.x + 0.5, z: at.z }]);
  assert.equal(run.quit().type, "left");
  assert.deepEqual(follow(run, [{ x: maze.exit.at.x - 0.5, z: maze.exit.at.z }, maze.exit.outside]), []);
});

test("乗り物や空に移ると、計測をやめる", () => {
  const run = new MazeRun(maze);
  const { outside, at } = maze.entrance;
  follow(run, [outside, { x: at.x + 0.5, z: at.z }]);
  assert.equal(run.update(0.1, null).type, "left");
  assert.equal(run.running, false);
});

test("いちばんの記録は、速くなったときだけ替わり、開き直しても残る", () => {
  const kept = new Map();
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  const book = new MazeBook(openDrawer(storage, "maze"));
  assert.equal(book.best, null);
  assert.equal(book.finished(50), true);
  assert.equal(book.finished(60), false);
  assert.equal(book.finished(40), true);
  assert.equal(new MazeBook(openDrawer(storage, "maze")).best, 40);
});

test("こわれた記録は、記録がないものとして扱う", () => {
  for (const text of ["{", '{"best":-1}', '{"best":"はやい"}']) {
    assert.equal(new MazeBook(openDrawer({ getItem: () => text, setItem() {} }, "maze")).best, null);
  }
});
