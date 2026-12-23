// 山の地形。座標は山のエリアの中心が原点で、-Zが北。南（+Z）の通路から、ふもとの村へ入る。
// どこでも車の上れる傾き（terrain.ts の CAR_CLIMB）より緩くして、行き止まりや引っかかる所を作らない。

export const PEAK = { x: 0, z: -12, height: 8.4 };
/** 頂上の平らな広場の半径。 */
export const PLAZA_RADIUS = 9;
// 北は囲いの茂みの内側で、南はふもとの村の手前で、高さを0に戻す
const FOOT = { north: 29, south: 34 };
// 裾と頂上の角を丸める割合。大きくすると中腹が急になり、車が上れなくなる
const ROUND = 0.15;

const clamp = (t: number) => Math.max(0, Math.min(1, t));

function ease(t: number) {
  if (t < ROUND) return (t * t) / (2 * ROUND * (1 - ROUND));
  if (t > 1 - ROUND) return 1 - (1 - t) ** 2 / (2 * ROUND * (1 - ROUND));
  return (t - ROUND / 2) / (1 - ROUND);
}

export function heightAt(x: number, z: number) {
  const dx = x - PEAK.x;
  const dz = z - PEAK.z;
  const distance = Math.hypot(dx, dz);
  const south = distance ? Math.max(0, dz / distance) : 0;
  const foot = FOOT.north + (FOOT.south - FOOT.north) * south * south;
  return PEAK.height * ease(clamp((foot - distance) / (foot - PLAZA_RADIUS)));
}
