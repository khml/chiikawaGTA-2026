// 入れる部屋の一覧。寸法、家具、立つ場所、色、飾れるかを部屋ごとに持ち、判定と見た目はここを読む。描画には依存しない。
// 座標は部屋の中心が原点で、扉は +Z の側。町のどこに扉があるかは、エリアの landmarks の room に部屋の id を書く。
import type { DecorSpot } from "./decor.ts";
import { SPOTS, WIDE_SPOTS } from "./decor.ts";
import type { Bounds, Obstacle, Point } from "./movement.ts";
import { resolvePosition } from "./movement.ts";

interface RoomSize { radius: number; walkRadius: number; wallHeight: number; height: number }
interface RoomFurniture extends Point { kind: string; r: number }
export interface Room {
  id: string; name: string; enterLabel: string;
  size: RoomSize; furniture: RoomFurniture[]; standing: Point[]; decorSpots: DecorSpot[];
  decorable: boolean;
  /** 持ち主の、cast.js の CAST の番号。だれの部屋でもなければ null。 */
  owner: number | null;
  /** 持ち主が座ってくつろぐ場所。 */
  rest?: Point;
  /** 本を読める場所。 */
  shelf?: Point & { reach: number };
  /** 買い物ができる場所。ある部屋は商店街の店で、id は shop.ts の STORES と同じ。 */
  counter?: Point & { reach: number };
  /** 店番のあいさつ。 */
  greeting?: string;
  colors: string[]; rings: string[]; doorColor: string; trinkets: string;
}
type RoomDefaults = "size" | "standing" | "decorSpots" | "decorable" | "owner" | "enterLabel";
type Look = Pick<Room, "furniture" | "colors" | "rings" | "doorColor" | "trinkets">;
interface Landmark extends Point { room?: string; r: number; face?: number }
/** 町にある扉の前。 */
export interface Door extends Point { room: Room; face: number }

// 歩ける丸を壁よりかなり内側にするのは、壁ぎわでもカメラがキャラの後ろに回れるようにするため
export const ROUND_SIZE = { radius: 4.6, walkRadius: 3, wallHeight: 3, height: 5 };

/** 入ったときの立ち位置。先頭が操作中のキャラ。 */
const STANDING = [{ x: 0, z: 2.3 }, { x: -0.85, z: 1.8 }, { x: 0.85, z: 1.8 }, { x: 0, z: 1.25 }];

// 家具の当たり判定の場所は部屋どうしでそろえ、形だけを変える。通り道を部屋ごとに作り直さずに済む
const furnished = (table: string, bed: string, shelf: string): RoomFurniture[] => [
  { kind: table, x: 0, z: -0.5, r: 0.6 },
  { kind: bed, x: -2.4, z: -1.1, r: 0.75 },
  { kind: shelf, x: 2.45, z: -1.15, r: 0.65 },
];

/** 持ち主が座ってくつろぐ場所。扉から奥へ歩く筋と、入ったときの立ち位置を避ける。 */
const REST = { x: 1.45, z: 0.35 };

const round = (room: Omit<Room, RoomDefaults> & Partial<Room>): Room => ({
  size: ROUND_SIZE, standing: STANDING, decorSpots: SPOTS,
  decorable: true, owner: null, enterLabel: "部屋に入る", ...room,
});

/** 持ち主のいる部屋。owner は cast.js の CAST の番号。 */
const friend = (id: string, owner: number, name: string, look: Look) => round({
  id, owner, name, rest: REST, enterLabel: `${name}の部屋に入る`, ...look,
});

export const HOME = round({
  id: "home", name: "おうち", enterLabel: "おうちに入る",
  furniture: furnished("table", "futon", "kitchen"),
  colors: ["#e9c48a", "#b7d3b0", "#e3efd9"],
  rings: ["#f6e7c1", "#d98c7a", "#f6e7c1"],
  doorColor: "#6f9fc4",
  trinkets: "cups",
});

/** 町づくりで広げたあとの丸いおうち。扉と家具と色は同じで、壁が遠くなる。 */
export const WIDE_HOME: Room = { ...HOME, size: { radius: 5.8, walkRadius: 4.2, wallHeight: 3, height: 5.6 }, decorSpots: WIDE_SPOTS };

const BOOKSHOP = round({
  id: "bookshop", name: "本屋", enterLabel: "本屋に入る", decorable: false,
  furniture: [
    { kind: "counter", x: -2.3, z: -0.7, r: 0.65 },
    { kind: "readingTable", x: 2.3, z: -0.8, r: 0.6 },
  ],
  /** 本を読める場所。奥の壁の本棚の前。 */
  shelf: { x: 0, z: -3, reach: 1.5 },
  colors: ["#c99f72", "#9c6f54", "#f4e8d0"],
  rings: ["#f4e8d0", "#8fa8c9", "#f4e8d0"],
  doorColor: "#4f8f7a",
  trinkets: "books",
});

/** 商店街の店。帳場の後ろに店番がいて、左右に見本を置く。 */
const store = (id: string, name: string, greeting: string, [keeper, left, right]: string[], look: Pick<Room, "colors" | "rings" | "doorColor" | "trinkets">) => round({
  id, name, greeting, enterLabel: `${name}に入る`, decorable: false,
  furniture: [
    { kind: "shopCounter", x: 0, z: -1.7, r: 0.55 },
    { kind: keeper, x: 0, z: -2.75, r: 0.4 },
    { kind: left, x: -2.3, z: -0.8, r: 0.65 },
    { kind: right, x: 2.3, z: -0.8, r: 0.65 },
  ],
  counter: { x: 0, z: -1, reach: 1.3 },
  ...look,
});

const MILL = round({
  id: "mill", name: "水車小屋", enterLabel: "水車小屋に入る", decorable: false,
  furniture: [
    { kind: "millstone", x: 0, z: -0.9, r: 0.75 },
    { kind: "millGears", x: -2.35, z: -0.9, r: 0.65 },
    { kind: "flourSacks", x: 2.35, z: -0.9, r: 0.65 },
  ],
  colors: ["#c9a276", "#9a7458", "#f1e4cb"],
  rings: ["#f1e4cb", "#7fa9b8", "#f1e4cb"],
  doorColor: "#5d8f86",
  trinkets: "flours",
});

const STORE_ROOMS = [
  store("clothesShop", "服屋", "いらっしゃい。ゆっくり着てみてね", ["snailKeeper", "shirtRack", "hatStand"], {
    colors: ["#d9b48c", "#e68aa6", "#fdeef2"], rings: ["#fdeef2", "#e68aa6", "#fdeef2"], doorColor: "#c9587c", trinkets: "hats",
  }),
  store("furnitureShop", "家具屋", "座りごこちを、ためしていってね", ["moleKeeper", "sofa", "cupboard"], {
    colors: ["#b98a5a", "#8a9a6a", "#f2ead6"], rings: ["#f2ead6", "#8a9a6a", "#f2ead6"], doorColor: "#7a5436", trinkets: "clocks",
  }),
  store("bakery", "パン屋", "焼きたてだよ。いいにおいでしょう", ["hedgehogKeeper", "breadRack", "oven"], {
    colors: ["#d8a86c", "#e0894a", "#fff3d6"], rings: ["#fff3d6", "#e0894a", "#fff3d6"], doorColor: "#b96a35", trinkets: "loaves",
  }),
  store("toyShop", "おもちゃ屋", "ほう、あそびに来たね", ["owlKeeper", "toyBox", "blockPile"], {
    colors: ["#e9c48a", "#5f9fd0", "#e8f4fc"], rings: ["#fff7da", "#f5cd6b", "#fff7da"], doorColor: "#3f7fb8", trinkets: "toys",
  }),
];

export const ROOMS = [
  HOME,
  friend("chiikawa", 0, "ちいかわ", {
    furniture: furnished("flowerTable", "cloudBed", "gardenShelf"),
    colors: ["#ecc6a4", "#f4c3cd", "#fdf0ee"], rings: ["#fff6e8", "#f3a6b4", "#fff6e8"],
    doorColor: "#ee8ea4", trinkets: "pots",
  }),
  friend("hachiware", 1, "ハチワレ", {
    furniture: furnished("mapTable", "hammock", "starDesk"),
    colors: ["#d3b285", "#8fb6da", "#eaf3fb"], rings: ["#eaf3fb", "#5f8fc0", "#eaf3fb"],
    doorColor: "#4f86c6", trinkets: "jars",
  }),
  friend("usagi", 2, "うさぎ", {
    furniture: furnished("drumTable", "yarnBed", "blockShelf"),
    colors: ["#cfd894", "#f6d77a", "#fff7da"], rings: ["#fff7da", "#8fbf66", "#fff7da"],
    doorColor: "#e8b62c", trinkets: "balls",
  }),
  friend("momonga", 3, "モモンガ", {
    furniture: furnished("stumpTable", "nestBed", "dresser"),
    colors: ["#d8b9a0", "#c5b0e0", "#f3edfb"], rings: ["#f3edfb", "#a98bd6", "#f3edfb"],
    doorColor: "#9b77cc", trinkets: "ribbons",
  }),
  BOOKSHOP,
  ...STORE_ROOMS,
  MILL,
];

export const roomOf = (id: string) => ROOMS.find((room) => room.id === id);

/** 部屋の中の扉の前。 */
export const exitOf = ({ size }: Pick<Room, "size">): Point => ({ x: 0, z: size.walkRadius });

/** 町にある扉の前。向きは建物の正面で、位置はエリアの情報から読み、決め打ちしない。 */
export function doorsOf(areas: { center: Point; local: { landmarks: Landmark[] } }[]): Door[] {
  return areas.flatMap(({ center, local }) => local.landmarks.filter(({ room }) => room).map(({ room, x, z, r, face = 0 }) => ({
    room: roomOf(room),
    x: center.x + x + Math.sin(face) * (r + 0.6),
    z: center.z + z + Math.cos(face) * (r + 0.6),
    face,
  })));
}

/** 部屋を出た人が立つ場所。扉の前に横並びにし、家や植物にめり込む所は押し戻す。 */
export const outsideSpot = (door: Pick<Door, "x" | "z" | "face">, index: number, obstacles: Obstacle[], bounds: Bounds) => {
  const side = index ? (index % 2 ? -1 : 1) * Math.ceil(index / 2) * 0.8 : 0;
  return resolvePosition({ x: door.x + Math.cos(door.face) * side, z: door.z - Math.sin(door.face) * side }, obstacles, bounds);
};

const SIT_AFTER = 2;
const DOZE_AFTER = 10;
const NAP_CYCLE = 14;

/**
 * 自分の部屋にいる持ち主の過ごし方。null、"sit"（座る）、"doze"（うとうと）。
 * still は立ち止まっている秒数。host は、呼ばれずに部屋で待っている持ち主。
 */
export function restingPose(still: number, host: boolean) {
  // 待っている持ち主は、入った人が来る前からくつろいでいる
  if (!host && still < SIT_AFTER) return null;
  return still % NAP_CYCLE >= DOZE_AFTER ? "doze" : "sit";
}
