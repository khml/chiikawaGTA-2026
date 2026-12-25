// 季節と天気と時刻で、川に何を浮かべ、どこに置くかの決まり。画面なしで確かめられるよう、描画を扱わない。
// どの位置も時刻から直接決める。1つずつ動かして覚えると、描く速さで結果が変わる。
import { flowAt } from "./boat.ts";
import { LANDINGS, nearBridge, nearestOnRiver, nearLanding, onRiver, RIVER } from "./river.ts";

import type { Point } from "./movement.ts";
import type { Season, Weather } from "./weather.ts";

export type Kind = "petal" | "lily" | "leaf" | "ice" | "snow" | "firefly" | "ripple";
export interface Sky { season: Season; weather: Weather; night: number }
export interface Spot { x: number; y: number; z: number; turn: number; scale: number }

/** 浮かべるのは、操作中の子を中心にした、この長さの川だけ。岸の雪の並びが、ちょうど割り切れる長さにする。 */
export const STRETCH = 70.4;
// 水ぎわからこれより離れると、川は建物や木の向こうで見えない
export const SEE_WITHIN = 35;
export const HEAR_WITHIN = 18;
// 窓の端で急に現れたり消えたりしないよう、この長さをかけて大きくする
const FADE = 5;
const SNOW_STEP = 1.1;
const WATER_Y = 0.05;

export const MOST: Record<Kind, number> = { petal: 320, lily: 70, leaf: 240, ice: 80, snow: (STRETCH / SNOW_STEP) * 2, firefly: 120, ripple: 140 };
export const KINDS = Object.keys(MOST) as Kind[];
// 画質の段階（quality.ts）ごとの割合
const SHARE = [1, 0.75, 0.55, 0.35];

/** 岸の雪は、間引くと歯抜けになるので減らさない。 */
export const countOf = (kind: Kind, level: number) =>
  (kind === "snow" ? MOST[kind] : Math.round(MOST[kind] * SHARE[Math.min(level, SHARE.length - 1)]));

export function showing({ season, weather, night }: Sky): Record<Kind, boolean> {
  return {
    petal: season === "spring",
    lily: season === "summer",
    leaf: season === "autumn",
    ice: season === "winter",
    snow: season === "winter",
    firefly: season === "summer" && night > 0.5 && weather !== "rain",
    ripple: weather === "rain",
  };
}

/** p の近くの川の、山のふもとからの距離。遠ければ null。 */
export function alongNear(p: Point): number | null {
  const { gap, along } = nearestOnRiver(p);
  return gap < SEE_WITHIN ? along : null;
}

export const loudness = (p: Point) => Math.max(0, Math.min(1, 1 - nearestOnRiver(p).gap / HEAR_WITHIN));

const frac = (x: number) => x - Math.floor(x);
const wrap = (x: number, size: number) => ((x % size) + size) % size;

// 浮かぶ物は数が多いので、川の点は毎回探さず、細かい間隔で1回だけ調べておく
const SAMPLE = 0.5;
let samples: { x: number; z: number; heading: number; half: number }[];
function sample(along: number) {
  samples ??= Array.from({ length: Math.floor(RIVER.length / SAMPLE) + 1 }, (_, k) => {
    const at = k * SAMPLE;
    const i = Math.max(1, RIVER.lengths.findIndex((length) => length >= at));
    const [a, b] = [RIVER.points[i - 1], RIVER.points[i]];
    const half = a.half + (b.half - a.half) * ((at - RIVER.lengths[i - 1]) / (RIVER.lengths[i] - RIVER.lengths[i - 1]));
    return { ...onRiver(at), half };
  });
  return samples[Math.round(along / SAMPLE)] ?? samples[samples.length - 1];
}

/** 山のふもとから along の所で、川の真ん中から横へ side（水面の半幅が1）、さらに out だけ外の点。 */
function across(along: number, side: number, out = 0) {
  const { x, z, heading, half } = sample(along);
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const past = along - Math.round(along / SAMPLE) * SAMPLE;
  const reach = half * side + Math.sign(side) * out;
  return { x: x + sin * past + cos * reach, z: z + cos * past - sin * reach, heading };
}

// 流れの速さは、真ん中からのずれで決まる。海の手前でゆるむ所は、使わない
const speeds: number[] = [];
function speedAt(side: number) {
  const lane = Math.round(Math.abs(side) * 20);
  if (speeds[lane] === undefined) {
    const flow = flowAt(across(RIVER.length / 3, lane / 20));
    speeds[lane] = Math.hypot(flow.x, flow.z);
  }
  return speeds[lane];
}

/**
 * i 番目の物の位置。center は alongNear の値。川の外にはみ出す分は null。
 * 町の決まった所を流れるので、center が動いても、ついて来ない。
 */
export function floaterAt(kind: Kind, i: number, time: number, center: number): Spot | null {
  const [a, b, c] = [frac(i * 0.754877 + 0.13), frac(i * 0.569840 + 0.41), frac(i * 0.381966 + 0.77)];
  const from = center - STRETCH / 2;
  const place = (at: number) => {
    const along = from + wrap(at - from, STRETCH);
    const fade = Math.min(1, (STRETCH / 2 - Math.abs(along - center)) / FADE);
    return along < 0 || along > RIVER.length ? null : { along, fade };
  };

  if (kind === "snow") {
    const k = Math.floor(i / 2);
    const at = place(k * SNOW_STEP);
    if (!at) return null;
    const n = Math.round(at.along / SNOW_STEP) * 2 + (i % 2);
    const p = across(at.along, i % 2 ? 1 : -1, 0.1 + frac(n * 0.618) * 0.35);
    // 橋の通り道と船着き場は、雪かきをしてある
    if (nearLanding(p) || nearBridge(p)) return null;
    return { x: p.x, y: 0.03, z: p.z, turn: p.heading + frac(n * 0.381) - 0.5, scale: at.fade * (0.75 + frac(n * 0.754) * 0.55) };
  }

  if (kind === "ripple") {
    const life = time / 1.3 + c;
    const round = Math.floor(life);
    const at = place(frac(a + round * 0.618) * STRETCH);
    if (!at) return null;
    const p = across(at.along, (frac(b + round * 0.414) - 0.5) * 1.8);
    return { x: p.x, y: WATER_Y + 0.004, z: p.z, turn: 0, scale: at.fade * (0.08 + frac(life) * 0.5) };
  }

  if (kind === "firefly") {
    const side = (b - 0.5) * 1.7;
    const at = place(a * STRETCH + Math.sin(time * 0.35 + i) * 0.8);
    if (!at) return null;
    const p = across(at.along, side);
    const x = p.x + Math.sin(time * 0.9 + i * 2.1) * 0.25;
    const z = p.z + Math.cos(time * 0.7 + i * 1.3) * 0.25;
    const blink = 0.55 + 0.45 * Math.sin(time * 2.2 + i * 4.7);
    return { x, y: 0.35 + c * 1.3 + Math.sin(time * 1.1 + i) * 0.18, z, turn: time + i, scale: at.fade * blink };
  }

  // 水草は、流れのない岸ぎわに根を張る
  if (kind === "lily") {
    // 3つで1株。3つめは、1つめの葉に咲く花
    const flower = i % 3 === 2;
    const at = place(Math.floor(i / 3) * (STRETCH / Math.ceil(MOST.lily / 3)) + (i % 3 === 1 ? 0.55 : 0));
    if (!at) return null;
    const p = across(at.along, (Math.floor(i / 3) % 2 ? 1 : -1) * (0.62 + b * 0.24));
    return { x: p.x, y: WATER_Y - 0.006 + (i % 3) * 0.008, z: p.z, turn: c * Math.PI * 2, scale: at.fade * (flower ? 0.35 : 0.7 + a * 0.6) };
  }

  const side = (b - 0.5) * 1.7;
  const at = place(a * STRETCH + time * speedAt(side));
  if (!at) return null;
  const p = across(at.along, side);
  // 花びらと落ち葉の一部は、まだ舞っていて、これから水に落ちる
  const falling = (kind === "petal" && i % 4 === 0) || (kind === "leaf" && i % 7 === 0);
  const height = falling ? frac(c - time * 0.12) * 2.2 : 0;
  return {
    x: p.x, y: WATER_Y + height + (i % 5) * 0.001, z: p.z,
    turn: c * Math.PI * 2 + time * (b - 0.5) * (falling ? 5 : 0.8), scale: at.fade * (0.75 + c * 0.5),
  };
}

/** 桟橋の先の灯り。props/river.js の createJetty の灯りの位置。 */
export function jettyLamp({ from, to }: { from: Point; to: Point }) {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const turn = Math.atan2(to.x - from.x, to.z - from.z);
  const [side, ahead] = [0.8, length - 0.15];
  return { x: from.x + Math.cos(turn) * side + Math.sin(turn) * ahead, y: 1.55, z: from.z - Math.sin(turn) * side + Math.cos(turn) * ahead };
}
export const JETTY_LAMPS = LANDINGS.map(jettyLamp);

/** 舟の舳先の灯り。props/boat.js の boatShape の灯りの位置。 */
export const boatLamp = ({ x, z, heading }: { x: number; z: number; heading: number }) =>
  ({ x: x + Math.sin(heading) * 1.36, y: 1.32, z: z + Math.cos(heading) * 1.36 });

/**
 * 灯りが水に映る帯の、向きと長さ。帯は見る人の方へ伸びる。水のない所へは伸ばさない。
 */
export function glint(lamp: Point, eye: Point, most = 5.5) {
  const turn = Math.atan2(eye.x - lamp.x, eye.z - lamp.z);
  let length = 0;
  while (length < most && nearestOnRiver({ x: lamp.x + Math.sin(turn) * (length + 0.4), z: lamp.z + Math.cos(turn) * (length + 0.4) }).gap < 0) length += 0.4;
  return { turn, length: Math.min(most, length) };
}
