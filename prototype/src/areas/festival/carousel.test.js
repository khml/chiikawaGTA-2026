import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { SOUNDS } from "../../sounds.ts";
import { SCALES, TUNES } from "../../town-tunes.ts";
import { CAROUSEL_TUNE } from "./carousel-tune.ts";
import { createCarousel } from "./carousel-view.js";
import {
  ANIMALS, audible, BARS_PER_TURN, BOB, bobOf, boardingSeats, boardingSpot, Carousel, DECK_RADIUS, exitSpots,
  HEAR_METERS, QUICK_STOP_SECONDS, RIDE_SECONDS, SEAT_RADIUS, seatAt, SEATS, SPEED, START_SECONDS, STOP_SECONDS,
} from "./carousel.ts";

const FRAME = 1 / 60;

/** 止まるまで進めて、毎コマの速さを返す。 */
function run(ride) {
  const speeds = [ride.speed];
  for (let time = 0; time < 120; time += FRAME) {
    const event = ride.update(FRAME);
    speeds.push(ride.speed);
    if (event === "stopped") return { speeds, seconds: time };
  }
  return { speeds, seconds: Infinity };
}

const smoothly = (speeds) => speeds.every((v, i) => !i || Math.abs(v - speeds[i - 1]) < 0.02);

test("動きだすと、なめらかに速くなり、回ったあと、なめらかに止まる", () => {
  const ride = new Carousel();
  assert.equal(ride.update(1), null);
  assert.equal(ride.angle, 0);
  assert.ok(ride.start());
  const { speeds, seconds } = run(ride);
  assert.ok(smoothly(speeds));
  assert.equal(Math.max(...speeds), SPEED);
  assert.deepEqual([speeds[0], speeds.at(-1), ride.phase], [0, 0, "waiting"]);
  assert.ok(Math.abs(seconds - (START_SECONDS + RIDE_SECONDS + STOP_SECONDS)) < 0.2, `${seconds}`);
});

test("回っている間は、もう一度動かせない", () => {
  const ride = new Carousel();
  ride.start();
  assert.ok(!ride.start());
});

test("動きだした直後でも、途中でも、止めるとなめらかに早く止まる", () => {
  for (const after of [0.5, START_SECONDS + 3, START_SECONDS + RIDE_SECONDS + 1]) {
    const ride = new Carousel();
    ride.start();
    for (let time = 0; time < after; time += FRAME) ride.update(FRAME);
    ride.stop(QUICK_STOP_SECONDS);
    const { speeds, seconds } = run(ride);
    assert.ok(smoothly(speeds), `${after}`);
    assert.ok(seconds <= QUICK_STOP_SECONDS + FRAME, `${after}: ${seconds}`);
  }
});

test("1周は曲の8小節で、曲1回分でちょうど2周する速さ", () => {
  assert.ok(Math.abs((Math.PI * 2) / SPEED - BARS_PER_TURN * CAROUSEL_TUNE.bar) < 1e-9);
  assert.ok(Math.abs((SPEED * CAROUSEL_TUNE.seconds) / (Math.PI * 2) - 2) < 1e-9);
});

test("動物は1小節に1回上下し、となりの席とは逆に動く", () => {
  const barAngle = SPEED * CAROUSEL_TUNE.bar;
  for (const angle of [0.1, 1, 4]) {
    assert.ok(Math.abs(bobOf(angle, 0) - bobOf(angle + barAngle, 0)) < 1e-9);
    assert.ok(Math.abs(bobOf(angle, 0) + bobOf(angle, 1)) < 1e-9);
    assert.ok(Math.abs(bobOf(angle, 0)) <= BOB);
  }
});

test("一緒に乗る子は、どの角度でも別々の席になり、先頭は乗り場に一番近い", () => {
  for (const angle of [0, 0.4, 2.9, 6]) {
    const seats = boardingSeats(4, angle, 1);
    assert.equal(new Set(seats).size, 4);
    const gap = (i) => {
      const p = seatAt({ x: 0, z: 0 }, angle, i);
      return Math.hypot(p.x - Math.sin(1) * SEAT_RADIUS, p.z - Math.cos(1) * SEAT_RADIUS);
    };
    assert.equal(Math.min(...Array.from({ length: SEATS }, (_, i) => gap(i))), gap(seats[0]));
  }
  assert.equal(new Set(boardingSeats(SEATS, 0, 0)).size, SEATS);
});

test("降りる場所は、床の外の乗り場の近くで、仲間どうしが重ならない", () => {
  const center = { x: 5, z: -3 };
  const stand = boardingSpot(center, 2);
  const spots = exitSpots(center, 2, 4);
  assert.deepEqual(spots[0], stand);
  spots.forEach((p, i) => {
    assert.ok(Math.hypot(p.x - center.x, p.z - center.z) > DECK_RADIUS + 0.4);
    assert.ok(Math.hypot(p.x - stand.x, p.z - stand.z) < 2);
    for (const q of spots.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 0.7);
  });
});

test("曲は近くだけで聞こえ、聞こえ始めた所より少し離れるまで続く", () => {
  assert.ok(audible(HEAR_METERS - 1, false));
  assert.ok(!audible(HEAR_METERS + 1, false));
  assert.ok(audible(HEAR_METERS + 1, true));
  assert.ok(!audible(HEAR_METERS + 5, true));
});

const midi = (hertz) => 69 + 12 * Math.log2(hertz / 440);
const melodyOf = ({ notes }) => notes.filter(({ part }) => part === "melody");

test("曲は、調に合い、旋律が大きく跳ばず、1拍より長く途切れない", () => {
  const { notes, seconds, bar } = CAROUSEL_TUNE;
  for (const { hertz } of notes) {
    const step = Math.round(midi(hertz) - 69);
    assert.ok(SCALES.major.includes(((step % 12) + 12) % 12), `${hertz}`);
  }
  const melody = melodyOf(CAROUSEL_TUNE);
  melody.forEach((note, i) => assert.ok(Math.abs(midi(melody[(i + 1) % melody.length].hertz) - midi(note.hertz)) < 9.01, `${i}`));
  let covered = 0;
  for (const { at, seconds: length } of [...notes, { at: seconds, seconds: 0 }]) {
    assert.ok(at - covered <= bar / 3 + 1e-6, `${covered}`);
    covered = Math.max(covered, at + length);
  }
});

test("曲は、どの効果音よりも小さく、町の曲のどれとも旋律が違う", () => {
  const quietest = Math.min(...Object.values(SOUNDS).map(({ volume }) => volume));
  const { notes } = CAROUSEL_TUNE;
  for (const { at, volume } of notes) {
    assert.ok(volume < quietest);
    assert.ok(notes.filter((n) => n.at <= at && at < n.at + n.seconds - 1e-6).reduce((sum, n) => sum + n.volume, 0) <= 0.2);
  }
  const shape = (tune) => melodyOf(tune).slice(0, 8).map(({ hertz }, i, all) => Math.round(midi(hertz) - midi(all[0].hertz))).join();
  for (const [name, tune] of Object.entries(TUNES)) assert.notEqual(shape(CAROUSEL_TUNE), shape(tune), name);
});

test("乗る動物は4種類以上で、乗り物全体を少ない描画回数で描く", () => {
  assert.ok(new Set(ANIMALS).size >= 4 && SEATS >= ANIMALS.length);
  const parent = new THREE.Group();
  createCarousel(parent, { x: 0, z: 0, face: 0 });
  let meshes = 0;
  parent.traverse((o) => o instanceof THREE.Mesh && meshes++);
  assert.ok(meshes <= 14, `${meshes}`);
});

test("回っても、乗る高さは床と屋根の間にある", () => {
  const parent = new THREE.Group();
  const { turn, roof } = createCarousel(parent, { x: 0, z: 0, face: 0 });
  roof.geometry.computeBoundingBox();
  for (let angle = 0; angle < 7; angle += 0.1) {
    turn(angle);
    const { y } = seatAt({ x: 0, z: 0 }, angle, 0);
    assert.ok(y > 0.4 && y + 1.4 < roof.geometry.boundingBox.min.y + 0.1, `${y}`);
  }
});
