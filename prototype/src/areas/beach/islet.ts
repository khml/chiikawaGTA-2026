// 小島の宝さがしの進み方。描画に依存しない。
import type { MissionEvent, MissionPoint, Player } from "../../missions.ts";
import type { Point } from "../../movement.ts";
import { DIG_SECONDS, STILL_SPEED } from "./treasure.ts";

/** 印の中心からこの距離で立ち止まると、掘れる。 */
export const MARK_RADIUS = 0.9;
// 宝箱が見えないまま終わらないよう、成功の前に少し待つ
const ADMIRE_SECONDS = 1.5;

/**
 * spots は、小島の印の場所。{ x, z, clue } の clue が、地図に書かれた手がかりになる。
 * 当たりは始めるたびに選び直す。random は試験で同じ場所を選び直すためにある。
 * 返す物の約束は missions.ts の MissionBoard を参照。
 */
export function isletTreasure(spots: (Point & { clue?: string })[], random = Math.random) {
  const marks = spots.map(({ x, z, clue }) => ({ x, z, clue, kind: "digspot" }));
  const treasure = marks[Math.floor(random() * marks.length)];
  let targets: MissionPoint[] = marks;
  let last: Point | null = null;
  let still = 0;
  let missed = false;
  let found = false;
  let admired = 0;

  return {
    get targets() {
      return targets;
    },
    get text() {
      if (found) return "宝箱を見つけた！";
      if (still) return "ほっています…";
      const place = `「${treasure.clue}のそば」`;
      return missed ? `からっぽだった。地図の印は${place}` : `地図の印は${place}。沖の小島へ泳いで、×の上で止まろう`;
    },
    get short() {
      return found ? "発見！" : still ? "ほっています" : `${treasure.clue}のそば`;
    },
    /** 宝が埋まっている印。 */
    treasure,
    update(dt: number, player: Player): MissionEvent | null {
      // 買い物中は時間が止まる
      if (!dt) return null;
      const speed = last ? Math.hypot(player.x - last.x, player.z - last.z) / dt : Infinity;
      last = { x: player.x, z: player.z };
      if (found) {
        admired += dt;
        return admired >= ADMIRE_SECONDS ? { type: "done" } : null;
      }
      const mark = targets.find((t) => Math.hypot(t.x - player.x, t.z - player.z) < MARK_RADIUS);
      still = mark && !player.driving && speed < STILL_SPEED ? still + dt : 0;
      if (still < DIG_SECONDS) return null;
      still = 0;
      if (mark !== treasure) {
        missed = true;
        targets = targets.filter((t) => t !== mark);
        return { type: "progress", text: "ここは からっぽ。地図をもう一度見よう" };
      }
      found = true;
      targets = [{ x: mark.x, z: mark.z, kind: "treasure", hidden: true }];
      return { type: "progress", text: "宝箱をほりだした！" };
    },
  };
}
