import assert from "node:assert/strict";
import { test } from "node:test";
import { heardAt, Listener, MAX_SAME, MAX_SOUNDS, secondsOf, SOUNDS, SWITCH_SECONDS, watchPicks } from "../src/sounds.js";
import { MissionBoard } from "../src/missions.ts";
import { weeding } from "../src/areas/field/weeding.js";

const DT = 1 / 60;
const still = { who: 0, position: { x: 0, y: 0, z: 0 }, speed: 0, driving: false, indoors: false, money: 100, talkers: [] };
/** 様子を順に見せて、鳴った音の名前を集める。 */
function listen(...steps) {
  const listener = new Listener();
  listener.update(DT, still);
  let now = still;
  return steps.flatMap((change) => {
    now = { ...now, event: undefined, picked: undefined, ...change };
    return listener.update(DT, now).map(({ name }) => name);
  });
}
const at = (x, y = 0) => ({ position: { x, y, z: 0 } });
const walk = (speed, seconds) => {
  const listener = new Listener();
  let count = 0;
  for (let t = 0; t <= seconds; t += DT) {
    count += listener.update(DT, { ...still, speed, ...at(t * speed) }).filter(({ name }) => name === "step").length;
  }
  return count;
};

test("始めた直後の様子だけでは、何も鳴らない", () => {
  assert.deepEqual(new Listener().update(DT, { ...still, ...at(9, 1), driving: true, indoors: true }), []);
});

test("歩くと足音が続き、走ると速くなり、立ち止まると鳴らない", () => {
  assert.ok(walk(0.9, 5) >= 8);
  assert.ok(walk(2.4, 5) > walk(0.9, 5) * 1.5);
  assert.equal(walk(0, 5), 0);
});

test("跳ぶ音と着地の音が、1回ずつ鳴る", () => {
  assert.deepEqual(listen(at(0, 0.1), at(0, 0.3), at(0, 0.1), at(0, 0), at(0, 0)), ["jump", "land"]);
});

test("車の乗り降りで1回ずつ鳴り、乗っている間の揺れや座席の高さでは、跳ぶ音も着地の音も出ない", () => {
  assert.deepEqual(listen({ driving: true, ...at(0, 0.6) }, at(1, 0.4), { driving: false, ...at(1, 0) }, {}), ["door", "door"]);
});

test("交代した相手が離れていたり、跳んでいたりしても、余分な音は出ない", () => {
  assert.deepEqual(listen({ who: 1, ...at(8, 0.5) }, { who: 0, ...at(0, 0) }), []);
});

test("部屋の出入りの直後は、暗転が終わるまで鳴らず、そのあとはまた鳴る", () => {
  const listener = new Listener();
  listener.update(DT, still);
  const heard = [];
  for (let t = 0; t < SWITCH_SECONDS + 0.2; t += DT) {
    listener.emit("tap");
    if (listener.update(DT, { ...still, indoors: true }).length) heard.push(t);
  }
  assert.ok(heard[0] >= SWITCH_SECONDS - DT * 2 && heard[0] < SWITCH_SECONDS + DT * 2, `${heard[0]}`);
});

test("依頼の開始、完了、時間切れは、別々の音になる", () => {
  const names = ["started", "completed", "failed"].map((type) => listen({ event: { type } }));
  assert.deepEqual(names, [["start"], ["success"], ["failed"]]);
});

test("お金が増えても減っても、1回だけ鳴る", () => {
  assert.deepEqual(listen({ money: 300 }, {}, { money: 150 }, {}), ["coin", "coin"]);
});

test("住人が話し始めたとき、その住人の場所で1回だけ鳴る", () => {
  const listener = new Listener();
  const talkers = [{ x: 3, z: 4, talks: 0 }, { x: 9, z: 9, talks: 2 }];
  listener.update(DT, { ...still, talkers });
  talkers[0].talks = 1;
  assert.deepEqual(listener.update(DT, { ...still, talkers }), [{ name: "talk", at: { x: 3, z: 4 }, strength: 1 }]);
  assert.deepEqual(listener.update(DT, { ...still, talkers }), []);
});

/** 依頼を、置いた場所を順に回って進め、拾った音を集める。 */
function pickAlong(stages, places, seconds = 30) {
  const board = new MissionBoard([{ title: "", seconds, reward: 0, start: { x: 0, z: 0 }, stages }]);
  const heard = [];
  for (const [x, dt = 0.1] of [[50], [0], ...places]) {
    const pickedBy = watchPicks(board);
    const event = board.update(dt, { x, z: 0, driving: false });
    heard.push(pickedBy(event));
  }
  return heard.filter(Boolean);
}
const spots = (...xs) => xs.map((x) => ({ x, z: 0 }));

test("草は最後の1本まで、抜くたびに鳴る", () => {
  const stages = [{ kind: "weed", onFoot: true, radius: 0.5, targets: spots(5, 10, 15) }];
  assert.deepEqual(pickAlong(stages, [[5], [10], [15]]), ["pluck", "pluck", "pluck"]);
});

test("貝がらや荷物を拾うと拾う音が鳴り、届け終えたときは鳴らない", () => {
  assert.deepEqual(pickAlong([{ kind: "shell", targets: spots(5, 10) }], [[5], [10]]), ["pick", "pick"]);
  assert.deepEqual(pickAlong([{ targets: spots(5) }, { targets: spots(10) }], [[5], [10]]), ["pick"]);
});

test("野原の草むしりは、抜くたびに鳴り、時間切れで終わるときは鳴らない", () => {
  const places = Array.from({ length: 40 }, (_, i) => ({ x: i * 6, z: 0 }));
  const heard = pickAlong([{ onFoot: true, targets: places, play: weeding }], [[6], [12], [3, 60]]);
  assert.deepEqual(heard, ["pluck", "pluck"]);
});

test("同じ音を続けて20回鳴らしても、同時に鳴る数は上限を超えない", () => {
  const listener = new Listener();
  for (let i = 0; i < 20; i++) {
    listener.emit("coin");
    listener.update(DT, still);
    assert.ok(listener.playing.length <= MAX_SAME);
  }
  const wait = Math.ceil(secondsOf("coin") / DT) + 1;
  for (let i = 0; i < wait; i++) listener.update(DT, still);
  listener.emit("coin");
  assert.equal(listener.update(DT, still).length, 1);
});

test("違う音が重なっても、同時に鳴る数は全体の上限を超えない", () => {
  const listener = new Listener();
  Object.keys(SOUNDS).forEach((name) => listener.emit(name));
  assert.equal(listener.update(DT, still).length, MAX_SOUNDS);
});

test("ほかの部品から、場所と強さを付けて音を足せる。知らない名前は受け付けない", () => {
  const listener = new Listener();
  listener.emit("land", { at: { x: 1, z: 2 }, strength: 0.5 });
  assert.deepEqual(listener.update(DT, still), [{ name: "land", at: { x: 1, z: 2 }, strength: 0.5 }]);
  assert.throws(() => listener.emit("ない音"), /知らない音/);
});

test("遠い音ほど小さく、画面の右の音は右から聞こえる", () => {
  const here = { x: 0, z: 0 };
  assert.ok(heardAt({ x: 1, z: 0 }, here, 0).volume > heardAt({ x: 10, z: 0 }, here, 0).volume);
  assert.ok(heardAt({ x: 5, z: 0 }, here, 0).pan > 0.5);
  assert.ok(heardAt({ x: 5, z: 0 }, here, Math.PI).pan < -0.5);
  assert.deepEqual(heardAt(undefined, here, 1), { volume: 1, pan: 0 });
});

test("あとから現れた住人の話し声も鳴り、入れ替わった住人の回数は引き継がない", () => {
  const listener = new Listener();
  const townsfolk = { x: 0, z: 0, talks: 0 };
  const lender = (x) => ({ x, z: 0, talks: 0 });
  const [first, second] = [lender(1), lender(2)];
  const talk = (...talkers) => listener.update(1, { ...still, talkers }).map(({ at }) => at.x);
  talk(townsfolk);
  talk(townsfolk, first);
  first.talks = 3;
  assert.deepEqual(talk(townsfolk, first), [1]);
  second.talks = 1;
  assert.deepEqual(talk(townsfolk, second), [2]);
});
