// スティックでの運転の手触り。指の小さなずれを弱め、倒した量で出す速さを決め、道の向きに戻るのを助ける。描画に依存しない。
import type { Point } from "./movement.ts";
import type { Pose } from "./vehicle.ts";

// 親指は、まっすぐ倒したつもりでも横へこのくらいずれる
const SLACK = 0.08;
// これより大きいと、少しだけ曲げたいときに切れなさすぎる
const CURVE = 1.4;

/** スティックの横の傾き（右が正）に応じた、ハンドルの切り方（左が正で -1〜1）。 */
export const steerOf = (x: number) => -Math.sign(x) * (Math.max(0, Math.abs(x) - SLACK) / (1 - SLACK)) ** CURVE;

const CREEP = 0.25;
const FULL = 0.85;
// 5mの道の角を、はみ出さずに回れる速さまで落とす。弱い切り方でも早めに落とさないと、曲がり始めで外へふくらむ
const CORNER = { slowdown: 0.6, early: 0.7 };

/** スティックを倒した量と、ハンドルの切り方に応じた、最高速に対する割合。 */
export function paceOf(tilt: number, steer: number) {
  const wanted = Math.min(1, CREEP + (1 - CREEP) * (tilt / FULL));
  return Math.min(wanted, 1 - CORNER.slowdown * Math.abs(steer) ** CORNER.early);
}

// 道をそれて走りたいときに、引き戻さない範囲
const NEAR_ROAD = 2.5;
const ALIGNED = 0.4;
/** 横の傾きがこれを超えたら、曲がろうとしているとみなす。 */
const HANDS_OFF = 0.3;
const HELP = 0.9;
const MAX_HELP = 0.3;

/** 道のすぐ近くで、道とほぼ同じ向きに走っているときの、道の向きへ戻すハンドル。x はスティックの横の傾き。 */
export function roadHelp({ x: px, z: pz, heading }: Pose, lines: Point[][], x: number) {
  const ease = 1 - Math.abs(x) / HANDS_OFF;
  if (ease <= 0) return 0;
  let nearest = NEAR_ROAD;
  let off = 0;
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1)));
      const distance = Math.hypot(px - a.x - dx * t, pz - a.z - dz * t);
      if (distance >= nearest) continue;
      // 道は逆向きにも走れるので、近い方の向きとの差を見る。交差点では、横切る道を選ばない
      const gap = Math.atan(Math.tan(Math.atan2(dx, dz) - heading));
      if (Math.abs(gap) > ALIGNED) continue;
      nearest = distance;
      off = gap;
    }
  }
  return Math.max(-MAX_HELP, Math.min(MAX_HELP, off * HELP)) * ease;
}
