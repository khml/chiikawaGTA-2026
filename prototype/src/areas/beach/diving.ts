// 貝もぐりの進み方。描画に依存しない。
import type { MissionEvent, MissionPoint, Player } from "../../missions.ts";
import type { Point } from "../../movement.ts";

/** 泡の中心からこの距離までなら、もぐれる。 */
export const DIVE_REACH = 1.1;
export const DIVE_SECONDS = 1.6;

/**
 * spots は、貝の光る泡の場所。もぐっている間は、息切れも、泳ぎ直しもない。
 * dive は、もぐり始めの0から浮かび上がる1までの進み。もぐっていなければ0で、キャラの動きに使う。
 * 返す物の約束は missions.ts の MissionBoard を参照。
 */
export function shellDiving(spots: Point[]) {
  const left: MissionPoint[] = spots.map(({ x, z }) => ({ x, z, kind: "bubbles" }));
  let near: MissionPoint | null = null;
  let diving: MissionPoint | null = null;
  let seconds = 0;

  const action = {
    label: "もぐる",
    use() {
      if (near && !diving) diving = near;
    },
  };

  return {
    targets: left,
    get text() {
      if (diving) return `貝をさがしています…（あと${left.length}こ）`;
      return near ? `ここで「もぐる」を押そう（あと${left.length}こ）` : `水面の光る泡まで泳いで、もぐろう（あと${left.length}こ）`;
    },
    get short() {
      return diving ? "もぐっている" : near ? "もぐるを押す" : `泡へ あと${left.length}こ`;
    },
    get action() {
      return near ? action : null;
    },
    get dive() {
      return diving ? seconds / DIVE_SECONDS : 0;
    },
    update(dt: number, player: Player): MissionEvent | null {
      const reach = (t: Point) => Math.hypot(t.x - player.x, t.z - player.z);
      // 途中で別のキャラに交代したら、もぐり直す
      if (diving && (player.driving || reach(diving) > DIVE_REACH + 0.5)) diving = null;
      if (!diving) {
        seconds = 0;
        near = player.driving ? null : left.filter((t) => reach(t) < DIVE_REACH).sort((a, b) => reach(a) - reach(b))[0] ?? null;
        return null;
      }
      seconds += dt;
      if (seconds < DIVE_SECONDS) return null;
      left.splice(left.indexOf(diving), 1);
      diving = near = null;
      seconds = 0;
      return left.length ? { type: "progress", text: `貝をひろった！ あと${left.length}こ` } : { type: "done" };
    },
    // 最後の1こを取りにもぐったあとに時間が切れても、失敗にしない
    timeUp: () => (diving && left.length === 1 ? { bonus: 0 } : null),
  };
}
