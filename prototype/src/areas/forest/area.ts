// 大きな森。西にあり、奥に大きなスフィンクスの像がある。主役の遊びはかくれんぼ。
import { SIZES } from "../../area-sizes.ts";
import type { Point } from "../../movement.ts";
import type { Mission, MissionPoint, Play, Player } from "../../missions.ts";
import { PARKING_OFFSET, createCircuits, createNetwork, outward } from "../../layout.ts";
import { clearOf, hedge, missionSpots, passageHedge, type Plant, scatter } from "../../scenery.ts";
import { deepNetwork, deepPlants, deepSolids, ENTRY, EXITS, LANDMARKS, parkingOf, signsOf, WALKS } from "./deep-plan.ts";
import { scareHunt, treasureSpot } from "./scare.ts";

const side = "west";
const half = SIZES.forest;
const entry = outward(side, -21);

const network = createNetwork({
  entry: [entry.x, entry.z], north: [8, -16], northwest: [-12, -14], west: [-13, 1],
  southwest: [-11, 15], south: [8, 16], middle: [3, 1],
}, [
  ["entry", "north", -1.5], ["north", "northwest", -0.8], ["northwest", "west", -0.8], ["west", "southwest", -0.6],
  ["southwest", "south", -1.2], ["south", "entry", -1.5], ["entry", "middle", 0.6], ["middle", "west", 0.5],
]);
const { roadside } = network;

const circuits = createCircuits([{ x: -2, z: -7.5, rx: 4.5, rz: 3.2 }, { x: -1, z: 9, rx: 4.5, rz: 3.2 }]);
const parking = [roadside("south", "entry", 0.5, PARKING_OFFSET), roadside("northwest", "west", 0.5, -PARKING_OFFSET)];

/** 正面(+Z)を、(x, z) から見て (tx, tz) の方へ向ける回転。 */
const facing = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);
const tree = (x: number, z: number, r: number, type: number, turn: number) => ({ kind: "bigtree", x, z, r, type, face: turn, color: "#6fa860" });
const home = (x: number, z: number, color: string, door: [number, number]) => ({ kind: "mushhouse", x, z, r: 2, color, face: facing(x, z, ...door) });

/** 像の体は前後に長いので、円ではなく四角でぶつかる。 */
export const sphinx = { kind: "sphinx", x: -20.8, z: 0, r: 3.5, face: Math.PI / 2, color: "#d9bd84", halfX: 3.4, halfZ: 2.8 };
export const ramen = { kind: "ramen", x: 9, z: -6, r: 2.5, color: "#e4604e", halfX: 2.4, halfZ: 1.9 };

const landmarks = [
  sphinx,
  ramen,
  home(9, 8.8, "#ee6f5c", [9, 1]),
  home(-18.5, -17.5, "#b79ad8", [-12, -14]),
  home(3, -22.5, "#f4a14f", [3, -16]),
  tree(17.5, -18, 1.6, 0, 0.4),
  tree(17, 17, 1.6, 1, 2.1),
  tree(-3, 22.5, 1.5, 2, 3.4),
  tree(-7.8, 8.8, 1.1, 1, 0.9),
  tree(-20, -11.5, 1.4, 2, 5),
  tree(-20.5, 10, 1.5, 0, 1.7),
  tree(22.5, -10, 1.3, 2, 2.6),
  tree(22.5, 11, 1.3, 0, 4.2),
  { kind: "bigshroom", x: -17, z: 18, r: 1.4, face: Math.PI, color: "#f08a62" },
  { kind: "bigshroom", x: -20.6, z: -6, r: 0.95, color: "#f5c04f" },
  { kind: "boulder", x: -7, z: -21.5, r: 1.4, color: "#a9b79a" },
];

/**
 * 隠れている子。道から見て大きな物の裏の、少し横にずらした所にいて、体の一部だけがのぞく。
 * face は子が顔を向ける方角。
 */
export const hiders = [
  { kind: "forest-acorn", x: -8.5, z: -23.1, face: 0.5 },
  { kind: "forest-leaf", x: -18.3, z: 19.5, face: 2.2 },
  { kind: "forest-kinoko", x: 17.1, z: 19.3, face: -2.4 },
  { kind: "forest-bud", x: -22, z: -6.7, face: 1.2 },
  { kind: "forest-moss", x: 19.8, z: -18.6, face: -0.7 },
].map((spot) => ({ ...spot, hidden: true }));

export const FIND_RADIUS = 1.6;
const NEAR = 13;
const VERY_NEAR = 5;

/** かくれんぼの進み方。場所を案内しない代わりに、いちばん近い子との距離を言葉で伝える。 */
export function hideAndSeek(targets: MissionPoint[]): Play {
  let left = [...targets];
  let hint = "かくれた5人を、歩いてさがそう";
  let brief = "5人をさがす";
  return {
    get targets() {
      return left;
    },
    get text() {
      return hint;
    },
    get short() {
      return brief;
    },
    update(dt: number, player: Player) {
      const away = (t: Point) => Math.hypot(t.x - player.x, t.z - player.z);
      const [nearest] = [...left].sort((a, b) => away(a) - away(b));
      if (player.driving) {
        hint = `車を降りて、歩いてさがそう（あと${left.length}人）`;
        brief = "車を降りる";
        return null;
      }
      const found = away(nearest) < FIND_RADIUS;
      if (found) left = left.filter((t) => t !== nearest);
      if (!left.length) return { type: "done" };
      const distance = Math.min(...left.map(away));
      const feeling = distance < VERY_NEAR ? "かなり近い！" : distance < NEAR ? "近くにいる…" : "森のどこかで、くすくす…";
      hint = `${feeling}（あと${left.length}人）`;
      const clue = distance < VERY_NEAR ? "かなり近い" : distance < NEAR ? "近いかも" : "どこかな";
      brief = `${clue} あと${left.length}人`;
      return found ? { type: "progress", text: `みつけた！ あと${left.length}人` } : null;
    },
  };
}

/** 肝だめしの出発点で、お宝を持ち帰る所。夜に森へ来ただけで始まらないよう、道から外す。 */
const gate = roadside("entry", "middle", 0.1, 3.4);

/** 出前を受け取る、ラーメン屋のカウンターの前。 */
const counter = { x: ramen.x, z: -2.6 };

const missions: Mission[] = [
  {
    title: "森のかくれんぼ", start: { x: 0.5, z: 4.4 }, seconds: 140, reward: 250,
    stages: [{ text: "かくれた5人を、歩いてさがそう", short: "5人をさがす", onFoot: true, targets: hiders, play: hideAndSeek }],
  },
  {
    title: "森のラーメン出前", from: "cook", cycled: true, start: counter, seconds: 80, reward: 110,
    stages: [
      { text: "きのこの家3軒に届けよう", short: "3軒へ出前", carry: true, targets: [{ x: 9, z: 5.3 }, { x: -15.2, z: -15.9 }, { x: 3, z: -19 }] },
    ],
  },
  {
    title: "夜の森の肝だめし", night: true, start: gate, reward: 350,
    stages: [{
      text: "明かりをよけて、森の奥のお宝を取りに行こう", short: "お宝を取りに", onFoot: true, noFly: true, targets: [treasureSpot],
      play: ([spot]) => scareHunt(spot, gate, woods.filter(({ kind }) => kind === "bush")),
    }],
  },
];

const clear = [
  ...parking.map((p) => ({ ...p, r: 2 })), // 夜の依頼の場所はよけない。よけると草木の並びが全部変わり、昼の景色まで変わる
  ...missionSpots(missions.filter(({ night }) => !night)).map((p) => ({ ...p, r: p.hidden ? 1.5 : 1.3 })),
  // カウンターの前と、像の正面は空けておく
  { x: ramen.x, z: -3.4, r: 1.8 }, { x: -16, z: 0, r: 2 },
];
const land = { ...network, circuits, landmarks };
const woods = scatter(land, [
  { kind: "wood", count: 22, r: 1, solid: 0.34 }, { kind: "toadstool", count: 14, r: 0.8, solid: 0.3 },
  { kind: "mossrock", count: 12, r: 0.7 }, { kind: "bush", count: 4, r: 0.9 },
], clear);

const grass = scatter(land, [
  { kind: "fern", count: 40, r: 0.55 }, { kind: "sprout", count: 26, r: 0.4 }, { kind: "flower", count: 36, r: 0.35 },
], [...clear, ...woods]);

/** 広げる前からある、真ん中の60m四方。外側の物が、ここの物をふさがないことを確かめるのにも使う。 */
export const heart = { ...network, circuits, landmarks, parking, missions };
const wide = deepNetwork(network);
const walks = [...circuits, ...WALKS];
const signs = signsOf(wide, [...landmarks, ...missionSpots(missions).map((p) => ({ ...p, r: 1 }))]);
/** 真ん中の草木のうち、外へ延ばした道にかからない物。散らし直すと、いまの木の場所が変わる。 */
const offRoads = (list: Plant[]) => wide.roads.slice(network.roads.length).reduce((left, { points }) => clearOf(left, points), list);
/** ぶつからずに通り抜けられる、足元の草花。 */
export const undergrowth = offRoads(grass);
const plants = [...hedge(half), ...passageHedge(side, half), ...offRoads(woods), ...deepPlants(wide, walks, signs)];

const solids = [
  ...landmarks.filter((mark) => !("halfX" in mark)).map(({ x, z, r }) => ({ x, z, r })),
  ...[sphinx, ramen].map(({ x, z, halfX, halfZ }) => ({ minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ })),
  ...LANDMARKS.map(({ x, z, r }) => ({ x, z, r })), ...deepSolids, ...signs.map(({ x, z, r }) => ({ x, z, r })),
];

// 料理番はカウンターの中で踏み台に乗り、客の側（依頼の光の中）から話しかけられる距離を広げてある。
// hop は屋根（高さ2.3m）に頭が届かない高さ
const cook = { x: ramen.x + 0.6, z: ramen.z + 0.45 };
const residents = [{
  who: "cook", ...cook, face: 0, lift: 0.55, reach: 3.1, hop: 0.35,
  thing: { kind: "step", ...cook, height: 0.55, r: 0.35 },
}];

/** ラーメン屋のお手伝い。出前と同じ料理番に話しかけて選び、お客さんはカウンターの前に立つ。 */
const kitchen = { who: "cook", dish: "ramen", guest: { x: ramen.x - 0.5, z: -3.3 } };

export const forest = {
  id: "forest", name: "大きな森", side, entry: ENTRY, ...wide, half,
  /** 北の水車の里への通路の出口。 */
  exits: EXITS,
  /** よそのエリアから届く荷物の受け取り場所と、よそのエリアへの配達。 */
  doorstep: roadside("entry", "middle", 0.6, 0.8),
  errand: { to: "meadow", item: "熱々のラーメン", title: "森からの遠い出前", from: "cook", cycled: true, short: "草原へ出前", start: counter, seconds: 95, reward: 250 },
  circuits: walks, parking: [...parking, ...parkingOf(wide)], ponds: [], landmarks: [...landmarks, ...LANDMARKS], plants, signs, solids, residents, missions, kitchen, villagers: 5, traffic: 2,
  lines: [
    "木が、おっきいね〜", "どこかで、くすくす聞こえた？", "きのこのおうち、住んでみたいな",
    "ラーメンのいいにおい…", "森の奥の大きな像、見た？", "こもれび、ぽかぽか",
  ],
  mapColor: "#aecb84",
};
