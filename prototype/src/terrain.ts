// 地面の高さの窓口と、坂を上れる限度。歩く物、車、置く物、カメラが、同じ高さと限度を見る。
// 1回の描画で何万回も呼ぶので、ここの計算は配列も物も作らない。
import type { Point } from "./movement.ts";

/** 場所 (x, z) の地面の高さ（m）。 */
export type HeightAt = (x: number, z: number) => number;

/** 高さを持つエリア。heightAt はエリアの中心が原点の座標で受け取る。 */
export interface Terrain { center: Point; half: number; heightAt?: HeightAt }

/** 歩いて上れる傾き（水平1mあたりに上がる高さ）。これより急な所は崖。下りはどこでもできる。 */
export const WALK_CLIMB = 0.8;
/** 車で上れる傾き。 */
export const CAR_CLIMB = 0.55;
/** 傾き1につき、車の最高速を減らす（下りでは増やす）割合と、その下限と上限。 */
export const SLOPE_SPEED = 1;
export const SLOPE_SPEED_MIN = 0.45;
export const SLOPE_SPEED_MAX = 1.35;
/** 傾き1につき、走っている車が坂の下へ引かれる加速（m/s²）。CAR_CLIMB を掛けても、いちばん鈍い車の加速より小さくする。 */
export const SLOPE_PULL = 5;

// 傾きを測るときに、前後左右へ見る長さ
const PROBE = 0.2;
// 等高線に沿った動きは、曲がった坂では少しだけ上がる。進んだ長さのこの割合までは、上りに数えない
const LEVEL = 0.01;

const flat: HeightAt = () => 0;
let current: HeightAt = flat;

/** 町を作るときに一度だけ呼ぶ。null なら、どこも平ら。 */
export function useGround(heightAt: HeightAt | null) {
  current = heightAt ?? flat;
}

/** 町の座標での地面の高さ。 */
export const groundAt: HeightAt = (x, z) => current(x, z);

/** 高さのあるエリアが1つでもあるか。平らな町では、坂の計算そのものを飛ばす。 */
export const isHilly = () => current !== flat;

/**
 * エリアごとの heightAt を、町の座標の1つの関数にする。どのエリアも平らなら null。
 * 高さは0以上にする。町の下に敷いた地面と物理の床が y=0 にあり、それより下は見えず、入れない。
 * エリアの端と通路の口は0にすること。外は平らなので、段差になる。
 */
export function worldHeight(areas: Terrain[]): HeightAt | null {
  const hilly = areas.filter((area) => area.heightAt);
  if (!hilly.length) return null;
  return (x, z) => {
    for (let i = 0; i < hilly.length; i++) {
      const { center, half, heightAt } = hilly[i];
      const dx = x - center.x;
      const dz = z - center.z;
      if (dx >= -half && dx <= half && dz >= -half && dz <= half) return Math.max(0, heightAt(dx, dz));
    }
    return 0;
  };
}

/** (x, z) で、向き (dirX, dirZ)（長さ1）へ進むときの傾き。reach は前後に見る長さ。上りが正。 */
export const gradeAlong = (x: number, z: number, dirX: number, dirZ: number, reach = PROBE) =>
  (current(x + dirX * reach, z + dirZ * reach) - current(x - dirX * reach, z - dirZ * reach)) / (2 * reach);

const slopeX = (x: number, z: number) => gradeAlong(x, z, 1, 0);
const slopeZ = (x: number, z: number) => gradeAlong(x, z, 0, 1);
/** 坂のいちばん急な上りの向きと、傾き。 */
export const slopeAt = (x: number, z: number): Point => ({ x: slopeX(x, z), z: slopeZ(x, z) });

/**
 * from から to へは、急すぎて上れないか。進む向きの傾きではなく、行き先の坂そのものの傾きで決める。
 * 進む向きで決めると、斜めにじぐざぐ進んで崖を上れる。
 */
export function tooSteep(fromX: number, fromZ: number, toX: number, toZ: number, limit: number) {
  const rise = current(toX, toZ) - current(fromX, fromZ);
  if (rise <= Math.hypot(toX - fromX, toZ - fromZ) * LEVEL) return false;
  const gx = slopeX(toX, toZ);
  const gz = slopeZ(toX, toZ);
  return gx * gx + gz * gz > limit * limit;
}

/** from から to への1歩を、崖では等高線に沿った向きに変える。それも上れなければ from のまま。 */
export function climbStep(from: Point, to: Point, limit = WALK_CLIMB): Point {
  if (current === flat || !tooSteep(from.x, from.z, to.x, to.z, limit)) return to;
  const gx = slopeX(to.x, to.z);
  const gz = slopeZ(to.x, to.z);
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const uphill = Math.max(0, dx * gx + dz * gz) / (gx * gx + gz * gz);
  const x = from.x + dx - gx * uphill;
  const z = from.z + dz - gz * uphill;
  return tooSteep(from.x, from.z, x, z, limit) ? { x: from.x, z: from.z } : { x, z };
}

// カメラが地面に寄れる近さと、間の地面を調べる数
const CLEARANCE = 0.35;
const SIGHT_STEPS = 12;
// 見ている所のすぐそばは調べない。足元の坂まで避けると、真上から見下ろすことになる
const SIGHT_FROM = 0.2;

/** カメラが地面に入らず、target との間を坂や崖にふさがれない高さ。camera の高さより低くはしない。 */
export function clearHeight(camera: Point & { y: number }, target: Point & { y: number }) {
  const dx = camera.x - target.x;
  const dz = camera.z - target.z;
  let height = camera.y;
  for (let i = 1; i <= SIGHT_STEPS; i++) {
    const t = i / SIGHT_STEPS;
    if (t < SIGHT_FROM) continue;
    const floor = current(target.x + dx * t, target.z + dz * t) + CLEARANCE;
    height = Math.max(height, target.y + (floor - target.y) / t);
  }
  return height;
}
