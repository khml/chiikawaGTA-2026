// 草むしり検定の進み方。描画に依存しない。
import type { MissionEvent, Player } from "../../missions.ts";
import type { Point } from "../../movement.ts";
import { gradeOf, passExam } from "../../notice-board.ts";

export const WEED_COUNT = 12;
export const PICK_RADIUS = 0.75;
/** 抜いた直後の足元に次が生えると、歩かずに稼げてしまうので、これより近くには生やさない。 */
export const MIN_SPAWN_DISTANCE = 4;
export const CHAIN_SECONDS = 3;
export const WEED_YEN = 8;
export const GOLD_YEN = 16;
const CHAIN_YEN = 1;
const CHAIN_LIMIT = 5;
// 生え直す草のうち、この間隔で1本が金色。最初の数本を抜けば1本目に出会える
const GOLD_EVERY = 7;
const FIRST_GOLD = 3;

/**
 * spots は草の生える候補の場所で、並び順に使う。乱数にしないのは、試験で同じ順を再現するため。
 * wallet から受ける級を決め、その本数を抜いたら合格。時間切れは不合格で、何も減らない。
 * 返す物の約束は missions.ts の MissionBoard を参照。
 */
export function weeding(spots: Point[], wallet: Parameters<typeof gradeOf>[0] = {}) {
  const grade = gradeOf(wallet);
  const weeds = spots.slice(0, WEED_COUNT).map(({ x, z }) => ({ x, z, kind: "grass" }));
  let cursor = WEED_COUNT;
  let spawned = 0;
  let count = 0;
  let bonus = 0;
  let chain = 0;
  let sincePick = Infinity;
  let driving = false;

  function spawn(player: Point) {
    const free = spots.map((_, i) => (cursor + i) % spots.length)
      .filter((i) => weeds.every((w) => w.x !== spots[i].x || w.z !== spots[i].z));
    const gap = (i: number) => Math.hypot(spots[i].x - player.x, spots[i].z - player.z);
    const next = free.find((i) => gap(i) >= MIN_SPAWN_DISTANCE) ?? free.reduce((a, b) => (gap(a) >= gap(b) ? a : b));
    cursor = next + 1;
    const { x, z } = spots[next];
    return { x, z, kind: spawned++ % GOLD_EVERY === FIRST_GOLD ? "goldgrass" : "grass" };
  }

  return {
    targets: weeds,
    seconds: grade.seconds,
    get text() {
      if (driving) return "車を降りて、草をぬこう";
      return count ? `${grade.name}　${count}/${grade.count}本　おまけ+${bonus}円` : `${grade.name}：走って草を${grade.count}本ぬこう！`;
    },
    get short() {
      if (driving) return "車を降りる";
      return count ? `${count}/${grade.count}本` : "草をぬく";
    },
    update(dt: number, player: Player): MissionEvent | null {
      sincePick += dt;
      driving = player.driving;
      if (driving) return null;
      const at = weeds.findIndex((w) => Math.hypot(w.x - player.x, w.z - player.z) < PICK_RADIUS + (player.reach ?? 0));
      if (at < 0) return null;

      const gold = weeds[at].kind === "goldgrass";
      chain = sincePick <= CHAIN_SECONDS ? chain + 1 : 0;
      sincePick = 0;
      const extra = Math.min(chain, CHAIN_LIMIT) * CHAIN_YEN;
      count++;
      bonus += WEED_YEN + (gold ? GOLD_YEN : 0) + extra;
      weeds[at] = spawn(player);
      if (count === grade.count) {
        const cheer = passExam(wallet, grade);
        return { type: "done", bonus: bonus + cheer, note: `　${grade.name}合格！${cheer ? `祝い金${cheer}円` : ""}` };
      }
      const praise = gold ? "金色の草！" : chain ? `${chain + 1}れんぞく！` : "ぬけた！";
      return { type: "progress", text: `${praise} ${count}本` };
    },
  };
}
