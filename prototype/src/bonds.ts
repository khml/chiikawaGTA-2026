// 描画に依存しない、仲良し度の決まり。下げる手段は用意しない。

interface Drawer { read(): any; write(record: unknown): unknown }

export const BOND_LEVELS = [
  { points: 0, name: "ともだち" },
  { points: 6, name: "なかよし" },
  { points: 16, name: "だいのなかよし" },
];
export const GREETS_FROM = 1;
export const GIFTS_FROM = 2;

export const GIFTS: Record<string, string> = { flower: "お花", acorn: "どんぐり", berry: "きのみ" };
export const GIFT_BY: Record<string, string> = { "ちいかわ": "flower", "ハチワレ": "berry", "うさぎ": "acorn", "モモンガ": "berry" };

const count = (value: any): number => (Number.isFinite(value) && value > 0 ? value : 0);

/** drawer は drawer.ts の入れ物。壊れた記録や知らない名前は捨てる。 */
export function createBonds(drawer: Drawer, names: string[]) {
  const kept = drawer.read();
  const points = Object.fromEntries(names.map((name) => [name, count(kept?.points?.[name])]));
  const gifts = Object.fromEntries(Object.keys(GIFTS).map((kind) => [kind, Math.floor(count(kept?.gifts?.[kind]))]));
  const save = () => drawer.write({ points, gifts });
  const level = (name: string) => BOND_LEVELS.findLastIndex((l) => points[name] >= l.points);

  return {
    gifts,
    points: (name: string) => points[name],
    level,
    /** 段が上がったら新しい段、そのままなら null。 */
    add(name: string, amount: number) {
      const before = level(name);
      points[name] += count(amount);
      save();
      return level(name) > before ? level(name) : null;
    },
    receive(kind: string) {
      gifts[kind]++;
      save();
    },
  };
}
