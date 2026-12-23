// 町の住人との仲良し度の決まり。仲間どうしの bonds.ts とは別の物。下げる手段は用意しない。

export const FRIEND_LEVELS = [
  { points: 0, name: "はじめまして" },
  { points: 8, name: "かおなじみ" },
  { points: 16, name: "しんゆう" },
];
export const GAINS: Record<string, number> = { talk: 1, gift: 3, request: 4, story: 5 };
/** 押し続けるだけで上がりきらないようにする、次に数えるまでの秒数。 */
export const RESTS: Record<string, number> = { talk: 30, gift: 60 };
export const GIFT_PRICE = 30;
export const FAVORITES: Record<string, string> = { cook: "しょうが", gourmet: "どんぐりクッキー", bookseller: "葉っぱのしおり", explorer: "方眼の紙" };

const count = (value: any) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

/** saved は前に record() で残した中身。壊れた値は0にする。 */
export function createFriendship(saved?: any) {
  const names = Object.keys(FAVORITES);
  const points = Object.fromEntries(names.map((who) => [who, count(saved?.points?.[who])]));
  const seen = Object.fromEntries(names.filter((who) => Number.isFinite(saved?.seen?.[who])).map((who) => [who, count(saved.seen[who])]));
  const rested = new Map<string, number>();
  const add = (who: string, kind: string, times = 1) => (points[who] += GAINS[kind] * count(times));

  return {
    points: (who: string) => points[who],
    level: (who: string) => FRIEND_LEVELS.findLastIndex((l) => points[who] >= l.points),
    add,
    /** 話しかける、好きな物を渡すは、間をおいたときだけ数える。now は秒。数えたら true。 */
    greet(who: string, kind: "talk" | "gift", now: number) {
      const key = `${who}:${kind}`;
      if (now - (rested.get(key) ?? -Infinity) < RESTS[kind]) return false;
      rested.set(key, now);
      add(who, kind);
      return true;
    },
    /** その住人の依頼を終えた回数の合計を渡す。増えた分だけ上がる。最初の回は、数え始めの印にする。 */
    requests(who: string, total: number) {
      const before = seen[who];
      seen[who] = count(total);
      if (before === undefined || seen[who] <= before) return 0;
      add(who, "request", seen[who] - before);
      return seen[who] - before;
    },
    record: () => ({ points: { ...points }, seen: { ...seen } }),
  };
}
