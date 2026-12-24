// 図鑑の記録と、お礼と、貝を拾ったことの見つけ方。描画は扱わない。
import { creatureOf } from "./creatures.ts";
import type { MissionBoard } from "./missions.ts";

interface Drawer { read(): any; write(record: unknown): unknown }

/** 図鑑がこの数になるたびに渡す家具（decor.ts の id）。 */
export const REWARDS = [
  { count: 10, gift: "fishtank" },
  { count: 20, gift: "bugcage" },
  { count: 30, gift: "shellshelf" },
  { count: 40, gift: "starlamp" },
  { count: 50, gift: "miniwheel" },
];

export class FieldGuide {
  drawer: Drawer;
  /** 種類ごとの、見つけた数。 */
  counts: Map<string, number>;

  /** drawer は drawer.ts の openDrawer。 */
  constructor(drawer: Drawer) {
    this.drawer = drawer;
    const saved = drawer.read()?.found;
    // 壊れた記録や、なくした種類が混じっていても起動できるよう、今ある種類の正しい数だけを戻す
    this.counts = new Map(Object.entries<any>(saved && typeof saved === "object" ? saved : {})
      .filter(([id, n]) => creatureOf(id) && Number.isSafeInteger(n) && n > 0));
  }

  get found() {
    return new Set(this.counts.keys());
  }

  get size() {
    return this.counts.size;
  }

  countOf(id: string) {
    return this.counts.get(id) ?? 0;
  }

  /** 見つけた物を残し、初めてなら true。 */
  add(id: string) {
    const count = this.countOf(id);
    this.counts.set(id, count + 1);
    this.drawer.write({ found: Object.fromEntries(this.counts) });
    return count === 0;
  }

  /** 届いているのに、まだ持っていないお礼。持ち物から数え直すので、受け取りの記録は持たない。 */
  dueRewards(owned: Set<string>) {
    return REWARDS.filter(({ count, gift }) => this.size >= count && !owned.has(gift));
  }

  /** 次のお礼。すべて届いたら null。 */
  get nextReward() {
    return REWARDS.find(({ count }) => this.size < count) ?? null;
  }
}

/** 貝が手に入る依頼と、そこで出会う場所（creatures.ts の PLACES）。 */
export const SHELL_MISSIONS: Record<string, string> = { "貝ひろい": "sand", "貝もぐり": "dive" };

/**
 * 依頼の動きを変えずに、貝を拾ったことを知るため、毎コマ残りの数を見比べる。
 * 返す関数は、前に呼んでから拾った分 { place, count, finished } を返す。なければ null。
 */
export function createShellWatch() {
  let last: { board: MissionBoard; title: string; left: number; times: number } | null = null;
  return (board: MissionBoard) => {
    const title = board.active ? board.mission.title : null;
    const now = SHELL_MISSIONS[title] ? { board, title, left: board.targets.length, times: board.timesOf(title) } : null;
    const before = last;
    last = now;
    if (!before) return null;
    const finished = before.board.timesOf(before.title) > before.times;
    // 時間切れや中止でも依頼は終わるので、終えた回数が増えたときだけ、残りを拾ったと数える
    const same = now && now.board === before.board && now.title === before.title;
    const count = finished ? before.left : same ? before.left - now.left : 0;
    return count > 0 ? { place: SHELL_MISSIONS[before.title], count, finished } : null;
  };
}
