import assert from "node:assert/strict";
import { test } from "node:test";
import { EARLY, GOOD, LEAD, PAY, payOf, perform, PERFECT, scoreOf, songClock, SONGS } from "../src/areas/festival/concert.js";
import { festival } from "../src/areas/festival/index.js";
import { meadow } from "../src/areas/meadow/index.js";
import { MissionBoard } from "../src/missions.ts";
import { createWorld } from "../src/world.js";

const STAGE = { x: 0, z: 0, deck: 0.3 };
const [slow, fast] = SONGS;

/** 時刻を手で進める時計で、演奏を始める。 */
function started(song = slow, lag = 0) {
  const clock = { now: 0 };
  const play = perform(song, STAGE);
  play.begin({ time: () => clock.now, lag: () => lag });
  const pressAt = (time) => {
    clock.now = time;
    play.action.use(false);
  };
  return { play, clock, pressAt };
}

/** すべての印を offset だけずらして押し、曲の終わりまで進める。 */
function playThrough(offset, song = slow) {
  const { play, clock, pressAt } = started(song);
  if (offset !== null) play.score.chart.forEach((at) => pressAt(at + offset));
  clock.now = play.score.seconds;
  return { play, event: play.update(0.05) };
}

for (const song of SONGS) {
  const { notes, chart, seconds, beat } = scoreOf(song);
  const name = `${song.pace}の曲`;

  test(`${name}：40秒ほどで、拍の上に印があり、続く印の判定は取り違えない間隔がある`, () => {
    assert.ok(seconds >= 37 && seconds <= 45, `${seconds}秒`);
    chart.forEach((at, i) => {
      assert.ok(Math.abs(at / beat - Math.round(at / beat)) < 1e-9, `${at}`);
      if (i) assert.ok(at - chart[i - 1] > GOOD * 2, `${at - chart[i - 1]}秒`);
    });
    assert.ok(chart[0] >= LEAD, "最初の印が、右端から流れてくる");
  });

  test(`${name}：小節の長さと和音の数がそろっている`, () => {
    assert.equal(song.chords.length, song.bars.length);
    for (const bar of song.bars) assert.match(bar, /^[0-9a-z.][0-9a-z.-]{7}$/);
  });

  test(`${name}：伴奏と半音でぶつかる旋律がなく、強い拍と長い音は和音の音`, () => {
    const semitone = (note) => Math.round(12 * Math.log2(note.hertz / 440) + 69) % 12;
    const overlaps = (a, b) => a.at < b.at + b.seconds - 1e-9 && b.at < a.at + a.seconds - 1e-9;
    const melody = notes.filter(({ part }) => part === "melody");
    const backing = notes.filter(({ part }) => part === "chord" || part === "bass");
    for (const note of melody) {
      for (const other of backing.filter((o) => overlaps(note, o))) {
        const gap = (semitone(note) - semitone(other) + 12) % 12;
        assert.ok(gap !== 1 && gap !== 11, `${note.at.toFixed(2)}秒`);
      }
      const bar = Math.floor(note.at / (beat * 4) + 1e-9);
      const slot = Math.round(note.at / (beat / 2)) % 8;
      const root = Number(song.chords[bar - song.countIn] ?? 0);
      const chord = [0, 2, 4].map((third) => (song.tonic + [0, 2, 4, 5, 7, 9, 11][(root + third) % 7]) % 12);
      if (slot % 4 === 0 || note.seconds >= beat * 2 - 1e-9) assert.ok(chord.includes(semitone(note)), `${bar}小節 ${slot}`);
    }
  });
}

test("2曲は、ゆっくりした曲と速い曲", () => {
  assert.ok(fast.bpm >= slow.bpm * 1.4);
  assert.ok(scoreOf(fast).chart.length > scoreOf(slow).chart.length);
});

for (const [off, word] of [[0, "perfect"], [PERFECT - 0.001, "perfect"], [-PERFECT + 0.001, "perfect"],
  [PERFECT + 0.01, "good"], [-GOOD + 0.001, "good"], [GOOD - 0.001, "good"], [-GOOD - 0.01, "miss"], [-EARLY + 0.001, "miss"]]) {
  test(`印から${off.toFixed(3)}秒で押すと ${word}`, () => {
    const { play, pressAt } = started();
    pressAt(play.score.chart[0] + off);
    assert.deepEqual(play.results, [word]);
  });
}

test("印が来るずっと前に押しても、数えない", () => {
  const { play, pressAt } = started();
  pressAt(play.score.chart[0] - EARLY - 0.01);
  assert.deepEqual(play.results, []);
});

test("押さずに通り過ぎた印は、はずれになる", () => {
  const { play, clock } = started();
  clock.now = play.score.chart[1] + 0.5;
  play.update(0.05);
  assert.deepEqual(play.results, ["miss", "miss"]);
});

test("押した知らせが遅れて届いても、押した瞬間の時刻で判定する", () => {
  const { play, clock } = started(slow, 0.15);
  clock.now = play.score.chart[0] + 0.15;
  play.action.use(false);
  assert.deepEqual(play.results, ["perfect"]);
});

test("長押しの繰り返しは数えない", () => {
  const { play, clock } = started();
  clock.now = play.score.chart[0];
  play.action.use(true);
  assert.deepEqual(play.results, []);
});

test("速い連打では、ほとんど当たらない", () => {
  for (const song of SONGS) {
    const { play, pressAt } = started(song);
    for (let t = 0; t < play.score.seconds; t += 0.1) pressAt(t);
    assert.ok(play.rate < 0.2, `${song.pace} ${play.rate}`);
  }
});

test("報酬は、全部はずしても80円、全部ぴったりで250円で、できばえが良いほど増える", () => {
  const pays = [null, 0.15, 0].map((offset) => PAY.min + playThrough(offset).event.bonus);
  assert.deepEqual([pays[0], pays[2]], [80, 250]);
  assert.ok(pays[1] > 80 && pays[1] < 250, `${pays[1]}`);
  for (let rate = 0; rate <= 1; rate += 0.01) assert.ok(payOf(rate) >= 80 && payOf(rate) <= 250);
});

test("全部はずしても、曲の終わりまで続き、終わるのは1回だけ", () => {
  const { play, clock } = started();
  clock.now = play.score.seconds - 0.1;
  assert.equal(play.update(0.05), null);
  clock.now = play.score.seconds;
  assert.equal(play.update(0.05).type, "done");
  assert.equal(play.update(0.05), null);
});

test("描画がどれだけ遅くても、印の位置と曲の時刻はずれない", () => {
  let wall = 100;
  const clock = songClock(() => wall);
  const play = perform(slow, STAGE);
  play.begin(clock);
  let played = 0;
  // 1コマが最大0.7秒かかっても、update に届く dt は0.05秒まで
  for (let i = 0; played < 30; i++) {
    const frame = 0.01 + ((i * 7) % 11) * 0.069;
    wall += frame;
    played += frame;
    play.update(Math.min(0.05, frame));
    for (const { index, ahead } of play.markers()) {
      assert.ok(Math.abs(ahead - (play.score.chart[index] - played)) < 0.05, `${i}`);
    }
  }
});

test("曲の時刻は、音の時計があればそれに合わせ、使えなくなっても飛ばない", () => {
  let wall = 0;
  let audio = null;
  const clock = songClock(() => wall, () => audio);
  [wall, audio] = [1, 50];
  assert.equal(clock.time(), 1);
  [wall, audio] = [2, 50.9];
  assert.ok(Math.abs(clock.time() - 1.9) < 1e-9);
  [wall, audio] = [3, null];
  assert.ok(Math.abs(clock.time() - 2.9) < 1e-9);
});

test("ページが隠れている間は曲の時刻が止まり、戻ると続きから進む", () => {
  let wall = 0;
  const clock = songClock(() => wall);
  wall = 5;
  clock.pause();
  wall = 65;
  assert.equal(clock.time(), 5);
  clock.resume();
  wall = 66;
  assert.equal(clock.time(), 6);
});

const world = () => createWorld([meadow, festival]);
const boardOf = () => new MissionBoard(world().areas[1].missions);
const nowhere = { x: 999, z: 999, driving: false };

/** 舞台から演奏会を受けて、最後まで演奏する。 */
function concert(board) {
  board.begin();
  board.update(0.05, nowhere);
  const { play } = board;
  let now = 0;
  play.begin({ time: () => now });
  now = play.score.seconds;
  return { song: play.song, event: board.update(0.05, nowhere) };
}

test("演奏会は舞台で受けたときだけ始まり、残り時間も残り時間のおまけもない", () => {
  const board = boardOf();
  const { start } = board.spot;
  board.update(0.05, nowhere);
  assert.equal(board.update(0.05, { ...start, driving: false }), null);
  const { event } = concert(board);
  assert.equal(event.type, "completed");
  assert.equal(event.earned, 80);
});

test("演奏会は、エリアの依頼の順番を進めず、何度でも受けられる", () => {
  const board = boardOf();
  const first = board.mission.title;
  concert(board);
  concert(board);
  assert.equal(board.mission.title, first);
});

test("最後まで演奏するたびに曲が入れ替わり、途中でやめたときは同じ曲になる", () => {
  const board = boardOf();
  const first = concert(board).song;
  board.begin();
  board.update(0.05, nowhere);
  const second = board.play.song;
  assert.notEqual(second, first);
  board.cancel();
  assert.equal(concert(board).song, second);
  assert.equal(concert(board).song, first);
});
