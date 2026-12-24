// 描画に依存しない、川の形。山のふもとから草原の西を通って海へ出る。
// 見た目、舟、つり、地図が同じ値を使う。座標は世界の座標で、エリアには属さない。
import { headingOn, pointOn, polyline } from "./layout.ts";

import type { Point } from "./movement.ts";
import type { HeightAt } from "./terrain.ts";

/** 川の曲がり角。どのエリアの四角にも岸がかからない所を選んである。half は水面の幅の半分。 */
const BENDS: [x: number, z: number, half: number][] = [
  [-56, -236, 4.6], [-56, -222, 4.2], [-54.5, -196, 4], [-53, -170, 4], [-45, -143, 4], [-40, -114, 4.4], [-52, -88, 4.6],
  [-68, -66, 4.4], [-70.5, -34, 4.4], [-70, 1, 4.4], [-70, 36, 4.8], [-63, 74, 5], [-46, 100, 5.2], [-39, 118, 5.4], [-39, 134, 7],
];
const STEPS = 12;

const smooth = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3);

const course = BENDS.slice(1).flatMap((_, i) => {
  const [a, b, c, d] = [BENDS[Math.max(0, i - 1)], BENDS[i], BENDS[i + 1], BENDS[Math.min(BENDS.length - 1, i + 2)]];
  const steps = i === BENDS.length - 2 ? STEPS + 1 : STEPS;
  return Array.from({ length: steps }, (_, k) => {
    const [x, z, half] = [0, 1, 2].map((n) => smooth(a[n], b[n], c[n], d[n], k / STEPS));
    return { x, z, half };
  });
});

/** 川の真ん中の線。始まりが山のふもと、終わりが海。 */
export const RIVER: { points: (Point & { half: number })[]; lengths: number[]; length: number } = { ...polyline(course), points: course };

/** 山のふもとから along 進んだ所の、川の真ん中と、海へ向かう向き。 */
export const onRiver = (along: number) => ({ ...pointOn(RIVER, along), heading: headingOn(RIVER, along) });

// 区間ごとに、始まりの点から水ぎわまでの、いちばん遠い距離
const REACHES = RIVER.points.slice(1).map((b, i) => Math.hypot(b.x - RIVER.points[i].x, b.z - RIVER.points[i].z) + Math.max(b.half, RIVER.points[i].half));
// 続けて呼ばれる点は近くにあるので、前に見つけた区間から当たりを付ける
let lately = 1;

/** p にいちばん近い川の真ん中。gap は水ぎわからの距離で、水の上は負。side は海へ向かって左が1、右が-1。 */
export function nearestOnRiver(p: Point) {
  const { points, lengths } = RIVER;
  let best = { gap: Infinity, along: 0, half: 0, side: 1, x: 0, z: 0 };
  // どの区間も、答えがこれより遠くなることはない
  const guess = points[lately];
  let most = Math.hypot(p.x - guess.x, p.z - guess.z) - guess.half + 1e-6;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    // 川の全部の点を毎コマ何十回も調べると重いので、届かない区間は飛ばす
    if (Math.max(Math.abs(p.x - a.x), Math.abs(p.z - a.z)) - REACHES[i - 1] > most) continue;
    const b = points[i];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
    const [x, z, half] = [a.x + dx * t, a.z + dz * t, a.half + (b.half - a.half) * t];
    const gap = Math.hypot(p.x - x, p.z - z) - half;
    if (gap >= best.gap) continue;
    lately = i;
    most = Math.min(most, gap);
    const side = (p.x - x) * dz - (p.z - z) * dx >= 0 ? 1 : -1;
    best = { gap, along: lengths[i - 1] + (lengths[i] - lengths[i - 1]) * t, half, side, x, z };
  }
  return best;
}

export const gapToRiver = (p: Point) => nearestOnRiver(p).gap;

/** 半径 radius の舟を、水の上に収める。岸に触れていなければ p のまま。 */
export function keepAfloat(p: Point, radius: number): Point {
  const near = nearestOnRiver(p);
  const over = near.gap + radius;
  if (over <= 0) return p;
  const from = near.gap + near.half;
  const k = Math.max(0, from - over) / (from || 1);
  return { x: near.x + (p.x - near.x) * k, z: near.z + (p.z - near.z) * k };
}

/** 草原から森への通路が川をまたぐ所。人と車は上を、舟は下を通る。 */
export const BRIDGE = { x: -70, z: 1, rise: 1.9, reach: 9.8, half: 7 };

/** 橋の高さ。通路の両端では0に戻り、エリアの中には坂を作らない。座標は橋の中心が原点。 */
const archAt: HeightAt = (x, z) =>
  (Math.abs(x) >= BRIDGE.reach || Math.abs(z) > BRIDGE.half ? 0 : (BRIDGE.rise * (1 + Math.cos((Math.PI * x) / BRIDGE.reach))) / 2);
export const BRIDGE_TERRAIN = { center: { x: BRIDGE.x, z: BRIDGE.z }, half: BRIDGE.reach + 0.2, heightAt: archAt };

/** 橋の上か、そのすぐ横。茂みや木を植えない。 */
export const nearBridge = ({ x, z }: Point) => Math.abs(x - BRIDGE.x) < BRIDGE.reach + 1 && Math.abs(z - BRIDGE.z) < BRIDGE.half + 3;

/** 川に沿うエリア。1つでも外した町では、行き先の無い川になるので流さない。 */
const ALONG = ["mountain", "field", "forest", "beach"];
export const riverFlows = (areas: { id: string }[]) => ALONG.every((id) => areas.some((area) => area.id === id));

/** 船着き場。from は陸の側、to は水の上の先。to のそばに舟が着く。 */
export interface Landing { id: string; name: string; from: Point; to: Point }
const landing = (id: string, name: string, at: Point, fromX: number): Landing => {
  // 水ぎわから、舟の横幅だけ真ん中へ出る
  const near = nearestOnRiver(at);
  const reach = near.half - 1.4;
  const length = near.gap + near.half;
  return { id, name, from: { x: fromX, z: at.z }, to: { x: near.x + ((at.x - near.x) / length) * reach, z: near.z + ((at.z - near.z) / length) * reach } };
};
/** 上流から順に並べる。陸の側は、どれも歩ける所か、そのすぐ外。 */
export const LANDINGS: Landing[] = [
  landing("mountain", "山のふもと", { x: -46, z: -190 }, -45),
  landing("field", "野原", { x: -31, z: -112 }, -30),
  landing("village", "水車の里", { x: -79, z: -60 }, -80),
  landing("bridge", "森の橋", { x: -61, z: 11 }, -60),
  landing("beach", "海辺", { x: -31, z: 112 }, -30),
];

/** 橋を支える柱。水の中にも立つので、舟はよける。 */
export const BRIDGE_PILLARS = [-5, 5].flatMap((x) => [-BRIDGE.half + 0.5, 0, BRIDGE.half - 0.5].map((z) => ({ x: BRIDGE.x + x, z: BRIDGE.z + z, r: 0.28 })));

/** 出入り口の両わきの茂み。無いと、空けた所から囲いの裏へ回り込める。 */
export const LANDING_BUSHES = LANDINGS.flatMap(({ from, to }) => [-2.9, 2.9].map((side, i) =>
  ({ kind: "bush", fence: true, x: from.x + Math.sign(from.x - to.x) * 0.9, z: from.z + side, r: 1.3, turn: i * 2, solid: 1 })));

/** 船着き場への出入り口。囲いの茂みを、桟橋の幅だけ空ける。 */
export const nearLanding = (p: Point) => LANDINGS.some(({ from }) => Math.abs(p.z - from.z) < 2 && Math.abs(p.x - from.x) < 4.5);
