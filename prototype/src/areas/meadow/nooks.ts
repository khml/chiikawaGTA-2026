// 草原の路地の塀と、歩いて見つける12か所の配置。当たり判定、見た目、記録、テストが同じ値を使う。
import type { Box, Point, Rect } from "../../movement.ts";
import { nook, type Nook, type NookTown } from "../../nook-types.ts";

/** 歩いてこの距離まで近づくと、見つけたことになる。 */
export const FIND_RADIUS = 1.4;


export const NOOKS: Nook[] = [
  nook("cats", 10.9, -33.8, "ねこの裏庭", "まあるく集まって、ひなたぼっこ中。", "住宅地の、家と家の細いすきまの奥"),
  nook("garden", -28.3, -28.5, "ひみつの花園", "お花のわっかが、そっと迎えてくれた。", "公園の、生け垣の道を通りぬけた先"),
  nook("laundry", -40.5, 22.1, "せんたく日和の小道", "洗いたての布が、風にひらひら。", "水辺の水車の近く、板塀の道の先"),
  nook("pumpkin", 31.8, 13.2, "かぼちゃの小道", "ころころ太った、かぼちゃがお出迎え。", "畑の納屋の前、石垣のあいだ"),
  nook("bridge", -24, 35.35, "小川の小さな橋", "橋の上は、水の音がよく聞こえる。", "水辺の、池と池をつなぐ流れ"),
  nook("windmill", 45.5, 41.2, "かざぐるまの丘", "小さな風車が、大きな風車のまねをしてる。", "大きな風車の、すぐそば"),
  nook("barn", 35, 6, "わらの寝床", "小鳥がふたり、ぬくぬく休んでいる。", "赤い納屋の、かげになった側"),
  nook("pond", -47.8, 42.5, "かくれ池の舟", "葉っぱの舟が、のんびり待っている。", "南西のすみの、いちばん小さな池"),
  nook("mushroom", -46, -36, "きのこの輪", "パステル色のきのこが、輪になっていた。", "公園の北西の、奥のほう"),
  nook("pudding", -12, -11.6, "プリンかげのお茶会", "小さなカップが、並んで待っている。", "大きなプリンの、かげ"),
  nook("shopback", -6.5, 5.5, "お店のうらの秘密基地", "木箱の机に、宝物の石がならんでる。", "水色の屋根のお店の、うしろ"),
  nook("homeback", -2.5, -18.15, "おうちのうらの日だまり", "切り株のいすで、ひと休みできそう。", "丸いおうちの、うしろ側"),
];

export const MEADOW_NOOKS: NookTown = {
  id: "meadow",
  name: "まんなか町",
  places: NOOKS,
  // 前の版で配ったお礼なので、数と家具の id は変えない
  rewards: [
    { count: 4, gift: "nook-cushion" },
    { count: 8, gift: "nook-lantern" },
    { count: 12, gift: "nook-birdhouse" },
  ],
};

/** 塀の高さ。いちばん低くしたカメラ（town/build.js の視点）より低いので、カメラが中に入らない。 */
export const WALL_HEIGHT = 0.9;
// 長い塀を1つの形にすると、透かすときに全体が薄くなるので、区切る
const PIECE = 2.1;

export type WallStyle = "picket" | "hedge" | "plank" | "stone";
export interface Wall extends Box { style: WallStyle }

const run = (style: WallStyle, minX: number, maxX: number, minZ: number, maxZ: number): Wall[] => {
  const upright = maxZ - minZ > maxX - minX;
  const [from, to] = upright ? [minZ, maxZ] : [minX, maxX];
  const count = Math.ceil((to - from) / PIECE);
  const step = (to - from) / count;
  return Array.from({ length: count }, (_, i) => {
    const [a, b] = [from + i * step, from + (i + 1) * step];
    return { style, kind: "nook-wall", ...(upright ? { minX, maxX, minZ: a, maxZ: b } : { minX: a, maxX: b, minZ, maxZ }) };
  });
};

/**
 * 路地の通れる幅の中身（塀の内側）。場所は outskirts.ts の RESERVED.alleys の中。
 * 車の直径（1.7m）より狭く、キャラ（直径0.72m）より広い。
 */
export const PASSAGES: Record<string, Rect> = {
  houses: { minX: 10.15, maxX: 11.65, minZ: -32.5, maxZ: -26.5 },
  park: { minX: -27, maxX: -19, minZ: -29.25, maxZ: -27.75 },
  water: { minX: -39.5, maxX: -35, minZ: 21.35, maxZ: 22.85 },
  farm: { minX: 30.8, maxX: 39, minZ: 12.45, maxZ: 13.95 },
};

export const WALLS: Wall[] = [
  ...run("picket", 9.9, 10.15, -32.5, -26.5), ...run("picket", 11.65, 11.9, -32.5, -26.5),
  ...run("hedge", -27, -19, -29.6, -29.25), ...run("hedge", -27, -19, -27.75, -27.4),
  ...run("plank", -39.5, -35, 21.1, 21.35), ...run("plank", -39.5, -35, 22.85, 23.1),
  ...run("stone", 30.8, 39, 12.2, 12.45),
  // 南側は、畑を回る住人の散歩道が横切る所を空ける
  ...run("stone", 30.8, 32.4, 13.95, 14.2), ...run("stone", 35, 36, 13.95, 14.2), ...run("stone", 38.6, 39, 13.95, 14.2),
];

// 曲がり角で仲間が塀の角に掛からないよう、出口の少し先まで1列にする
const MOUTH = 1.2;
const SPACING = 0.95;

/** 路地の中と出入り口の少し先。 */
const alleyAt = ({ x, z }: Point) => Object.values(PASSAGES).find(({ minX, maxX, minZ, maxZ }) => {
  const upright = maxZ - minZ > maxX - minX;
  const [endX, endZ] = upright ? [0, MOUTH] : [MOUTH, 0];
  return x >= minX - endX && x <= maxX + endX && z >= minZ - endZ && z <= maxZ + endZ;
});

export const inAlley = (p: Point) => Boolean(alleyAt(p));

/** 路地では仲間が後ろの1列になるので、頭の上から先頭が見える角度まで、視点を上げる。 */
export const ALLEY_PITCH = 0.7;

/**
 * 路地にいる間の、仲間の向かう場所。横に並ぶと塀の向こうへ出るので、後ろに1列で並ぶ。
 * 路地の外なら null。heading は先頭の向き（Object3D の rotation.y）。
 */
export function alleySlots(leader: Point, heading: number, count: number): Point[] | null {
  const alley = alleyAt(leader);
  if (!alley) return null;
  const { minX, maxX, minZ, maxZ } = alley;
  const upright = maxZ - minZ > maxX - minX;
  const along = upright ? leader.z : leader.x;
  const middle = upright ? (minX + maxX) / 2 : (minZ + maxZ) / 2;
  const back = (upright ? Math.cos(heading) : Math.sin(heading)) < 0 ? 1 : -1;
  return Array.from({ length: count }, (_, i) => {
    const at = along + back * SPACING * (i + 1);
    return upright ? { x: middle, z: at } : { x: at, z: middle };
  });
}

/** 散らした木は透かせないので、この内側からは抜いて、子と目印が葉に隠れないようにする。 */
export const nearNook = ({ x, z }: Point, margin = 4.5) => NOOKS.some((o) => Math.hypot(o.x - x, o.z - z) < margin);
