// 部屋の飾り方の決まり。どこに何を置けるかと、記録の読み直しだけを扱い、形は props/furniture.js が持つ。

type Fits = "floor" | "wall" | "rug";
/** fits は置ける場所の種類。height は、カメラの前をふさぐかを決めるための高さ。 */
export interface Furniture {
  id: string; kind: "furniture" | "theme"; name: string; note: string;
  fits?: Fits; height?: number; price?: number;
  /** おもちゃ屋だけの品。 */
  only?: "toyShop";
}
export interface DecorSpot { id: string; fits: Fits; name: string; angle: number; x: number; z: number }
/** 部屋の飾り。spots は、場所の id ごとの家具の id。 */
export interface RoomLook { spots: Record<string, string>; theme: string | null }
interface Point3 { x: number; y: number; z: number }

export const FURNITURE: Furniture[] = [
  { id: "vase", kind: "furniture", fits: "floor", height: 1, name: "花びん", price: 100, note: "おうちの床に飾れる" },
  { id: "rug", kind: "furniture", fits: "rug", height: 0, name: "丸い敷物", price: 200, note: "おうちの真ん中に敷ける" },
  { id: "painting", kind: "furniture", fits: "wall", height: 0, name: "かべの絵", price: 250, note: "おうちの壁に飾れる" },
  { id: "lamp", kind: "furniture", fits: "floor", height: 1.5, name: "灯り", price: 350, note: "おうちの床に飾れる" },
  { id: "bookshelf", kind: "furniture", fits: "floor", height: 1.4, name: "本棚", price: 600, note: "おうちの床に飾れる" },
  { id: "plush", kind: "furniture", fits: "floor", height: 1.3, name: "大きなぬいぐるみ", price: 900, note: "おうちの床に飾れる" },
  { id: "blockTower", kind: "furniture", fits: "floor", height: 1.2, name: "積み木の塔", price: 300, note: "おうちの床に飾れる", only: "toyShop" },
  { id: "toyTrain", kind: "furniture", fits: "floor", height: 0.8, name: "おもちゃの汽車", price: 450, note: "おうちの床に飾れる", only: "toyShop" },
  { id: "rockingBird", kind: "furniture", fits: "floor", height: 1.1, name: "ゆらゆら小鳥", price: 700, note: "おうちの床に飾れる", only: "toyShop" },
  // 値段の無い物は、お店に並ばず、依頼のお礼でだけもらえる
  { id: "acorn", kind: "furniture", fits: "floor", height: 1.1, name: "木の実の置物", note: "キメラを追い払ったお礼" },
  { id: "fishtank", kind: "furniture", fits: "floor", height: 1.1, name: "水槽", note: "図鑑が10種類のお礼" },
  { id: "bugcage", kind: "furniture", fits: "floor", height: 1, name: "虫かご", note: "図鑑が20種類のお礼" },
  { id: "shellshelf", kind: "furniture", fits: "floor", height: 1.1, name: "貝がらの棚", note: "図鑑が30種類のお礼" },
  { id: "starlamp", kind: "furniture", fits: "floor", height: 1.2, name: "星あかりのランプ", note: "図鑑が40種類のお礼" },
  { id: "miniwheel", kind: "furniture", fits: "floor", height: 1.1, name: "小さな水車", note: "図鑑が50種類のお礼" },
  { id: "soupPot", kind: "furniture", fits: "floor", height: 1, name: "寸胴の置物", note: "料理番の話のお礼" },
  { id: "foodMap", kind: "furniture", fits: "wall", height: 0, name: "おいしい地図", note: "食いしん坊の話のお礼" },
  { id: "nameBook", kind: "furniture", fits: "floor", height: 1.1, name: "名前入りの本", note: "本屋の話のお礼" },
  { id: "oldCompass", kind: "furniture", fits: "floor", height: 1, name: "古いコンパス", note: "探検家の話のお礼" },
  { id: "picnicRug", kind: "furniture", fits: "rug", height: 0, name: "ピクニックの敷物", note: "よるのピクニックのお礼" },
  { id: "marutaSign", kind: "furniture", fits: "wall", height: 0, name: "まるた屋の小さな看板", note: "まるた屋を開いたお礼" },
  { id: "season-blossom", kind: "furniture", fits: "floor", height: 1.2, name: "花まつりの花かざり", note: "春のお祭りのお礼" },
  { id: "season-chime", kind: "furniture", fits: "wall", height: 0, name: "水あそびの風鈴", note: "夏のお祭りのお礼" },
  { id: "season-basket", kind: "furniture", fits: "floor", height: 0.9, name: "実りのかご", note: "秋のお祭りのお礼" },
  { id: "season-lantern", kind: "furniture", fits: "floor", height: 1.1, name: "冬の灯りのランタン", note: "冬のお祭りのお礼" },
  { id: "cave", kind: "theme", name: "洞穴ふうの部屋", price: 1200, note: "おうちの壁と床の色が変わる" },
  { id: "matsuri", kind: "theme", name: "お祭りふうの部屋", price: 1500, note: "おうちの壁と床の色が変わる" },
  { id: "nook-cushion", kind: "furniture", fits: "floor", height: 0.7, name: "ねこのクッション", note: "まんなか町の場所を4か所見つけたお礼" },
  { id: "nook-lantern", kind: "furniture", fits: "floor", height: 1.1, name: "小道のランタン", note: "まんなか町の場所を8か所見つけたお礼" },
  { id: "nook-birdhouse", kind: "furniture", fits: "floor", height: 1.3, name: "小鳥の家", note: "まんなか町の場所を12か所見つけたお礼" },
  { id: "nook-bottleboat", kind: "furniture", fits: "floor", height: 1.1, name: "小びんの中の舟", note: "海辺の場所を4か所見つけたお礼" },
  { id: "nook-ferris", kind: "furniture", fits: "floor", height: 1.2, name: "小さな観覧車", note: "お祭り広場の場所を4か所見つけたお礼" },
  { id: "nook-hayseat", kind: "furniture", fits: "floor", height: 0.8, name: "わらのいす", note: "野原の場所を4か所見つけたお礼" },
  { id: "nook-stumplamp", kind: "furniture", fits: "floor", height: 0.9, name: "切り株のあかり", note: "森の場所を4か所見つけたお礼" },
  { id: "nook-teatray", kind: "furniture", fits: "floor", height: 0.7, name: "お茶のおぼん台", note: "水車の里の場所を4か所見つけたお礼" },
];

const DEGREE = Math.PI / 180;
const at = (angle: number, radius: number) => ({ angle: angle * DEGREE, x: Math.sin(angle * DEGREE) * radius, z: Math.cos(angle * DEGREE) * radius });

export const PAINTING_WIDTH = 0.9;
export const FLOOR_RADIUS = 0.55;
/**
 * 飾る場所。floorAt と wallAt は、床の物と壁の物を置く、部屋の中心からの距離。
 * angle は部屋の中心から見た向きで、扉のある +Z が 0。name は、入ったとき（奥を向く）の見え方で付ける。
 */
export const spotsFor = ({ floorAt, wallAt }: { floorAt: number; wallAt: number }): DecorSpot[] => [
  { id: "center", fits: "rug", name: "真ん中", angle: Math.PI, x: 0, z: 0.2 },
  { id: "back-left", fits: "floor", name: "左の奥", ...at(-140, floorAt) },
  { id: "back-right", fits: "floor", name: "右の奥", ...at(140, floorAt) },
  { id: "left", fits: "floor", name: "左", ...at(-98, floorAt) },
  { id: "right", fits: "floor", name: "右", ...at(98, floorAt) },
  { id: "front", fits: "floor", name: "扉のそば", ...at(32, floorAt) },
  { id: "wall-left", fits: "wall", name: "左の壁", ...at(-160, wallAt) },
  { id: "wall-right", fits: "wall", name: "右の壁", ...at(160, wallAt) },
];

// 床の場所は、歩く人の体が届く所より外に置く。通り道に置くと、組み合わせによっては扉まで行けなくなる
/** 丸いおうちの飾る場所。id と名前は、どの部屋でも同じ。 */
export const SPOTS = spotsFor({ floorAt: 3.95, wallAt: 4.54 });

/** 広げたおうちの飾る場所。前からある id は変えず、後ろに足すので、置いた家具はそのまま残る。 */
export const WIDE_SPOTS: DecorSpot[] = [
  ...spotsFor({ floorAt: 5.15, wallAt: 5.74 }),
  { id: "wide-front-left", fits: "floor", name: "扉の左", ...at(-32, 5.15) },
  { id: "wide-front-right", fits: "floor", name: "右の手前", ...at(64, 5.15) },
  { id: "wide-wall-left", fits: "wall", name: "左の手前の壁", ...at(-86, 5.74) },
  { id: "wide-wall-right", fits: "wall", name: "右の手前の壁", ...at(86, 5.74) },
];

/** 広げる前後のどちらかにある場所すべて。記録を読むときは、広げたかを知らなくても残せるよう、こちらを見る。 */
export const ALL_SPOTS = [...SPOTS, ...WIDE_SPOTS.slice(SPOTS.length)];

const itemOf = (id: string) => FURNITURE.find((item) => item.id === id);
const spotOf = (id: string) => ALL_SPOTS.find((spot) => spot.id === id);

export const plainRoom = (): RoomLook => ({ spots: {}, theme: null });

/** その場所に置ける持ち物。 */
export const choicesFor = (spotId: string, owned: Set<string>) =>
  FURNITURE.filter(({ id, fits }) => fits === spotOf(spotId).fits && owned.has(id));

export const themesIn = (owned: Set<string>) => FURNITURE.filter(({ id, kind }) => kind === "theme" && owned.has(id));

/** 家具は1つずつしかないので、ほかの場所にあれば、そこからは外れる。itemId が null なら外す。 */
export function arrange(room: RoomLook, spotId: string, itemId: string | null): RoomLook {
  const spots = Object.fromEntries(Object.entries(room.spots).filter(([spot, item]) => spot !== spotId && item !== itemId));
  if (itemId) spots[spotId] = itemId;
  return { ...room, spots };
}

/** 記録から戻す。壊れた記録や、品ぞろえを変える前の記録でも、置ける物だけを残す。 */
export function restoreRoom(saved: any, owned: Set<string>) {
  let room = plainRoom();
  for (const { id } of ALL_SPOTS) {
    const item = saved?.spots?.[id];
    if (choicesFor(id, owned).some((choice) => choice.id === item) && !Object.values(room.spots).includes(item)) {
      room = arrange(room, id, item);
    }
  }
  if (themesIn(owned).some(({ id }) => id === saved?.theme)) room.theme = saved.theme;
  return room;
}

const CLEARANCE = 0.25;

/** 床の家具が、カメラを包むか、カメラと focus の間をふさぐか。 */
export function blocksView(spot: Pick<DecorSpot, "fits" | "x" | "z">, itemId: string, camera: Point3, focus: Point3) {
  if (spot.fits !== "floor") return false;
  const [dx, dz] = [focus.x - camera.x, focus.z - camera.z];
  const along = ((spot.x - camera.x) * dx + (spot.z - camera.z) * dz) / (dx * dx + dz * dz || 1);
  const t = Math.min(1, Math.max(0, along));
  const reach = Math.hypot(camera.x + dx * t - spot.x, camera.z + dz * t - spot.z);
  const height = camera.y + (focus.y - camera.y) * t;
  return reach < FLOOR_RADIUS + CLEARANCE && height < itemOf(itemId).height + CLEARANCE;
}
