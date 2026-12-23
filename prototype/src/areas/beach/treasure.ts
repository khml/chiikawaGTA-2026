// 夜の宝探しの進み方。描画に依存しない。
import type { MissionEvent, MissionPoint, Player } from "../../missions.ts";
import type { Point } from "../../movement.ts";

/** 宝をこの距離より近くで立ち止まると、掘り出せる。 */
export const DIG_RADIUS = 1.4;
export const DIG_SECONDS = 1;
// 操作を離したあとの惰性や、住人に押される分は「立ち止まっている」に含める
export const STILL_SPEED = 0.5;
// 最後の1こが見えないまま終わらないよう、成功の前に少し待つ
const ADMIRE_SECONDS = 1.5;
/** しんごうの丸が1つ増える距離。遠いほうから並べる。 */
const SIGNAL_RANGES = [16, 11, 7, 4, DIG_RADIUS];

export const signalAt = (distance: number) => SIGNAL_RANGES.filter((range) => distance < range).length;
const meter = (level: number) => "●".repeat(level) + "○".repeat(SIGNAL_RANGES.length - level);

/**
 * spots は埋まっている候補を、浜の西、中央、東の順に同じ数ずつ並べたもの。
 * 区画ごとに1つ選ぶので、宝が1か所に固まらない。random は試験で同じ場所を選び直すためにある。
 * 返す物の約束は missions.ts の MissionBoard を参照。
 */
export function treasureHunt(spots: Point[], random = Math.random) {
  const size = spots.length / 3;
  const buried = [0, 1, 2].map((zone) => spots[zone * size + Math.floor(random() * size)]);
  const found: MissionPoint[] = [];
  let hint = "宝箱を3こ、歩いてさがそう";
  let brief = "宝箱を3こ探す";
  let last: Point | null = null;
  let still = 0;
  let admired = 0;

  const rest = () => `あと${buried.length}こ`;

  return {
    get targets() {
      return found;
    },
    get text() {
      return hint;
    },
    get short() {
      return brief;
    },
    /** まだ埋まっている場所。画面には出さない。 */
    buried,
    update(dt: number, player: Player): MissionEvent | null {
      // 買い物中は時間が止まる
      if (!dt) return null;
      const speed = last ? Math.hypot(player.x - last.x, player.z - last.z) / dt : Infinity;
      last = { x: player.x, z: player.z };
      if (!buried.length) {
        admired += dt;
        return admired >= ADMIRE_SECONDS ? { type: "done" } : null;
      }
      if (player.driving) {
        still = 0;
        hint = `車を降りて、歩いてさがそう（${rest()}）`;
        brief = "車を降りる";
        return null;
      }
      const away = (t) => Math.hypot(t.x - player.x, t.z - player.z);
      const [nearest] = [...buried].sort((a, b) => away(a) - away(b));
      const close = away(nearest) < DIG_RADIUS;
      still = close && speed < STILL_SPEED ? still + dt : 0;
      if (still < DIG_SECONDS) {
        const note = still ? "ほっています…" : close ? "ここで止まろう！" : rest();
        hint = `しんごう ${meter(signalAt(away(nearest)))}　${note}`;
        brief = still ? "ほっています" : close ? "ここで止まる" : `さがす ${meter(signalAt(away(nearest)))}`;
        return null;
      }
      still = 0;
      buried.splice(buried.indexOf(nearest), 1);
      found.push({ x: nearest.x, z: nearest.z, kind: "treasure", hidden: true });
      hint = buried.length ? `宝箱を見つけた！（${rest()}）` : "ぜんぶ見つけた！";
      brief = buried.length ? `発見！ ${rest()}` : "ぜんぶ発見！";
      return { type: "progress", text: buried.length ? `宝箱をほりだした！ ${rest()}` : "宝箱を3こ、ぜんぶほりだした！" };
    },
    // 掘り終えてから成功を待つ間に時間が切れても、失敗にしない
    timeUp: () => (buried.length ? null : { bonus: 0 }),
  };
}
