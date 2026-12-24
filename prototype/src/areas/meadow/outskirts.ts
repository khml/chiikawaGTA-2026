// 広げた草原の外側の街並みの配置。見た目、当たり判定、地図、テストが同じ値を使う。
// 座標は half=60 の草原に合わせて手で決めている。描く物は outskirts-view.js が作る。
import { createCircuits, createNetwork, distanceToLine, HALF_SIZE, networkOf, outward, type RoadNetwork, type Side, SIDES } from "../../layout.ts";
import { across, clearOf, hedge } from "../../scenery.ts";
import type { Point, Rect } from "../../movement.ts";
import { nearNook, WALLS } from "./nooks.ts";
import { SHOPPING_SOLIDS, STOREFRONTS } from "./shopping.ts";
import { TIME_TRIAL } from "./time-trial.ts";
import { BASE_RADIUS } from "./tower.ts";

// これより内側は、作り込み済みの真ん中の町。何も足さない
const KEPT = HALF_SIZE - 3;

const rect = (minX: number, maxX: number, minZ: number, maxZ: number): Rect => ({ minX, maxX, minZ, maxZ });
const inRect = (p: Point, { minX, maxX, minZ, maxZ }: Rect, margin = 0) =>
  p.x > minX - margin && p.x < maxX + margin && p.z > minZ - margin && p.z < maxZ + margin;

/**
 * あとの作業のために空けてある場所。道以外の固い物は置かない。
 * 空き地に見えないよう敷いてある花や石畳（outskirts.fillers）は、当たり判定が無いので外せる。
 */
export const RESERVED = {
  /** 商店街の4軒と通り。 */
  shopping: rect(5, 27, 29, 39.5),
  /** 速い大通りにする北の直線と、信号を置く交差点。halfWidth は道の中心から空けてある幅。 */
  boulevard: { from: { x: -38, z: -46 }, to: { x: 38, z: -46 }, halfWidth: 6.5, junction: { x: 1, z: -46 } },
  /** バス停。外周の道を時計回りに1周する順。heading はそこでの道の向き。 */
  busStops: [
    { id: "boulevard", name: "大通り", x: -16.5, z: -39.8, heading: 1.57 },
    { id: "houses", name: "住宅地", x: 41.5, z: -12.5, heading: 0.12 },
    { id: "shopping", name: "商店街", x: 14.7, z: 40.4, heading: -1.43 },
    { id: "water", name: "水辺", x: -23.2, z: 39.1, heading: -1.78 },
    { id: "park", name: "公園", x: -40.6, z: -12.8, heading: 3.02 },
  ],
  /** 展望台。固い物は塔の胴だけ（tower.ts）。 */
  tower: { x: -34.5, z: -32.5, r: 4.5 },
  /** 路地。地区ごとに1つ。車の入れない細い通り道にする。 */
  alleys: {
    houses: rect(9.9, 11.9, -32.5, -26.5),
    park: rect(-27, -19, -29.6, -27.4),
    water: rect(-39.5, -35, 21, 23.2),
    farm: rect(30.8, 39, 12.2, 14.2),
  },
};

export const DISTRICTS = [
  { id: "houses", name: "住宅地", x: 1, z: -1 },
  { id: "park", name: "公園", x: -1, z: -1 },
  { id: "water", name: "水辺", x: -1, z: 1 },
  { id: "farm", name: "畑", x: 1, z: 1 },
];

/** その場所がある地区の id。草原を東西南北の道で4つに分ける。 */
export const districtOf = ({ x, z }: Point) => DISTRICTS.find((d) => d.x === (x < 1 ? -1 : 1) && d.z === (z < 1 ? -1 : 1)).id;

const RING = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
// 北の辺は大通りにするので、まっすぐにする
const CORNERS: Record<string, number[]> = { northeast: [38, -46], southeast: [39.1, 39.1], southwest: [-39.1, 39.1], northwest: [-38, -46] };
const RING_BEND: Record<string, number> = { north: 0, northwest: 0 };
// 住宅地の角を斜めに抜ける道と、その両端の分かれ目。
// 出口の道（25m）の途中につなぐと、分かれ目の間が短すぎて町の車が向き合ったまま動けなくなる
const LANE = { "lane-north": [21, -46], "lane-east": [44.8, -19] };
const LANE_BEND = -6;
// 外周のうち、途中に分かれ目がある辺
const SPLITS: Record<string, string> = { "north northeast": "lane-north", "northeast east": "lane-east" };

const BOULEVARD = ["northwest north", "north lane-north", "lane-north northeast"];
const BOULEVARD_HALF = 5;
/** 信号のある分かれ目。どちらも、大通りに脇道が1本つながる。 */
const SIGNALS = ["north", "lane-north"];

/** 外周の道、草原の出口からそこへ伸びる道、住宅地の道。出口の先は、となりのエリアへの通路と一直線になる。 */
function outerRoads(area: Pick<RoadNetwork, "nodes">, half: number) {
  const junctions = Object.fromEntries([
    ...RING.map((name) => [name, CORNERS[name] ?? Object.values(outward(name as Side, half - 14))]),
    ...Object.entries(LANE),
    ...Object.values(SIDES).map(({ gate }) => [gate, [area.nodes[gate].x, area.nodes[gate].z]]),
  ]);
  const links: [from: string, to: string, bend: number][] = [
    // 時計回りにつなぐと、正のふくらみがすべて外側を向く
    ...RING.flatMap((name, i): [string, string, number][] => {
      const next = RING[(i + 1) % RING.length];
      const via = SPLITS[`${name} ${next}`];
      const bend = RING_BEND[name] ?? 1.5;
      return via ? [[name, via, bend / 2], [via, next, bend / 2]] : [[name, next, bend]];
    }),
    ...Object.entries(SIDES).map(([side, { gate }]): [string, string, number] => [gate, side, 0]),
    ["lane-north", "lane-east", LANE_BEND],
  ];
  return createNetwork(junctions, links.map(([from, to, bend]) =>
    [from, to, bend, BOULEVARD.includes(`${from} ${to}`) ? BOULEVARD_HALF : undefined] as const));
}

// 信号の柱。分かれ目ごとに南西と北東の角に立て、交差点の中心と横断歩道をよける。
// lane-north の北西は木が、南東は斜めの脇道が近いので、ほかの角には立てられない。
// heads は灯りの箱。face は灯りを見せる向き、arm は柱から道の上へ腕を伸ばす向き
const signalPost = (x, z, ...heads) => ({ x, z, r: 0.2, heads });
const signalHead = (approach, face, arm) => ({ approach, face, arm });
const SIGNAL_POSTS = [
  signalPost(-3.6, -39.1, signalHead("main", Math.PI / 2, [0, -1]), signalHead("side", 0, [1, 0])),
  signalPost(5.6, -52.9, signalHead("main", -Math.PI / 2, [0, 1])),
  signalPost(17.7, -39.1, signalHead("main", Math.PI / 2, [0, -1]), signalHead("side", 0.28, [1, 0])),
  signalPost(22.5, -52.9, signalHead("main", -Math.PI / 2, [0, 1])),
];

const house = (x: number, z: number, face: number, color: string) => ({ x, z, face, color, r: 1.75 });
const [PINK, BLUE, YELLOW, GREEN, PURPLE] = ["#f3a6b4", "#8fc3e6", "#f5cd6b", "#a9c98b", "#c3aee6"];
const NORTH = Math.PI;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;

const HOUSES = [
  house(8, -29.4, NORTH, PINK), house(13.8, -29, NORTH, YELLOW), house(19.6, -28.8, NORTH, BLUE),
  house(30, -18, EAST, GREEN), house(30, -11.5, EAST, PURPLE), house(30, -5, EAST, PINK),
  house(34.5, -36.3, -0.75, BLUE), house(40.4, -8, WEST, GREEN),
  house(52, -6, WEST, PURPLE), house(52, -15, WEST, PINK), house(52, -24, WEST, YELLOW), house(50, -33, -1.1, BLUE),
];

// 水面。view では真ん中の池と同じ描き方をし、釣りもできる
const PONDS = [
  { x: -33, z: 31, rx: 4, rz: 3.6 },
  { x: -18, z: 35, rx: 3.8, rz: 2.6 },
  { x: -44.6, z: 44.2, rx: 2.6, rz: 2.2 },
];
// 池どうしをつなぐ小川。浅いので歩いて渡れる
const CREEK = [{ x: -29.5, z: 32.5 }, { x: -26, z: 35.5 }, { x: -21.5, z: 35.2 }];

const FIELDS = [
  rect(31, 39.5, 14.5, 25.5),
  rect(49.5, 54, 5, 27),
  rect(5, 27, 50, 53.5),
];
const LOTS = [rect(30.5, 39, 27.5, 34.5)];

// 固い物。solid は当たり判定の円で、物の中心からのずれ
const post = (dx, dz, r = 0.16) => ({ dx, dz, r });
const PROPS = [
  { kind: "gazebo", x: -36, z: -19, solid: [post(-1.5, -1.5), post(1.5, -1.5), post(-1.5, 1.5), post(1.5, 1.5)] },
  { kind: "swing", x: -16.5, z: -33.5, solid: [post(-1.4, 0), post(1.4, 0)] },
  { kind: "slide", x: -9, z: -33.5, solid: [post(0, 0, 0.9)] },
  { kind: "bench", x: -30.5, z: -10, face: WEST, solid: [post(0, 0, 0.6)] },
  { kind: "bench", x: -30.5, z: -27, face: -2.2, solid: [post(0, 0, 0.6)] },
  { kind: "bench", x: -52, z: -10, face: EAST, solid: [post(0, 0, 0.6)] },
  { kind: "mill", x: -36.5, z: 15, face: EAST, solid: [post(0, 0, 1.75)] },
  { kind: "barn", x: 35, z: 9.5, face: EAST, solid: [post(0, 0, 2.3)] },
  { kind: "windmill", x: 45.5, z: 45.5, face: -2.36, solid: [post(0, 0, 1.6)] },
  { kind: "scarecrow", x: 33.5, z: 20, face: EAST, solid: [post(0, 0)] },
  { kind: "hay", x: 29.5, z: 14, solid: [post(0, 0, 0.8)] },
  { kind: "hay", x: 29.5, z: 24, solid: [post(0, 0, 0.8)] },
];
const FLOWERBEDS = [
  { x: -36, z: -8, r: 2.4 }, { x: -23.5, z: -34, r: 2.2 }, { x: -52, z: -20, r: 2 }, { x: -36, z: -19, r: 3.2 },
];

// 街灯。道のどこに、中心から左（外周を時計回りに進むときの外側）へどれだけ寄せて立てるか。大通りの分は、空けてある幅の外に立てる
const LAMPS = [
  ["northwest", "north", 0.2, -7.2], ["northwest", "north", 0.75, -7.2], ["north", "lane-north", 0.55, -7.2], ["lane-north", "northeast", 0.6, -7.2],
  ["northeast", "lane-east", 0.55, 3.5], ["lane-east", "east", 0.5, 3.5], ["east", "southeast", 0.3, 3.5], ["east", "southeast", 0.75, 3.5],
  ["southeast", "south", 0.25, 3.5], ["southeast", "south", 0.75, 3.5], ["south", "southwest", 0.25, 3.5], ["south", "southwest", 0.75, 3.5],
  ["southwest", "west", 0.3, 3.5], ["southwest", "west", 0.75, 3.5], ["west", "northwest", 0.25, 3.5], ["west", "northwest", 0.75, 3.5],
  ["lane-north", "lane-east", 0.3, 3.4], ["lane-north", "lane-east", 0.7, 3.4],
];
const LANTERNS = [[-28.4, 27.2], [-37.6, 26.4], [-29.5, 38.4], [-22.8, 31.6], [-13, 32.2]].map(([x, z]) => ({ x, z, r: 0.25 }));

const CIRCUITS = [
  { x: 36.5, z: -30, rx: 2.4, rz: 3 },
  { x: -36, z: -19, rx: 4.2, rz: 5.4 },
  { x: -32.8, z: 31, rx: 4.9, rz: 5.2 },
  { x: 35.5, z: 20, rx: 3.8, rz: 7 },
];

/** 通路の両脇に、となりのエリアの景色を少しずつ増やす。歩ける所の外なので、当たり判定は無い。 */
function transitions() {
  const themes: Record<Side, string> = { north: "field", east: "festival", west: "forest", south: "beach" };
  return (Object.entries(themes) as [Side, string][]).flatMap(([side, theme]) => Array.from({ length: 9 }, (_, step) => [-1, 1].map((edge) => {
    const t = step / 8;
    return {
      side, theme, edge, t, size: 0.8 + t * 0.9,
      ...outward(side, 58.5 + step * 2.5, edge * (9.8 + (step % 3) * 1.1)),
    };
  })).flat());
}

/** 地区ごとの木と花。道、空けた場所、置物をよけて、すき間なく散らす。 */
function greenery(network, circuits, half, solids, keepOut) {
  const passages = (Object.keys(SIDES) as Side[]).map((side) => [outward(side, KEPT), outward(side, half)]);
  const taken = [...solids];
  // 道までの距離は調べる線が多く、起動が延びるので、ほかの条件で外れない点だけに使う
  const fits = (p, r, gap) => Math.max(Math.abs(p.x), Math.abs(p.z)) > KEPT + r + 1.5
    && (p.x ** 4 + p.z ** 4) ** 0.25 < half - 5.2 - r
    && taken.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > o.r + r + gap)
    && !keepOut(p, r)
    && passages.every((line) => distanceToLine(p, line) > 8 + r)
    && network.roadGap(p) > r + 0.7
    && circuits.every(({ points }) => distanceToLine(p, points) > r + 0.75);
  /** 黄金角で散らすので、毎回同じ景色になる。 */
  const scatter = (count, r, gap, offset) => {
    const found = [];
    for (let i = 1; found.length < count && i < 9000; i++) {
      const a = i * 2.39996 + offset;
      // 角度の黄金角と同じ比を使うと、点が渦の筋に並ぶ
      const reach = half * 1.1 * Math.sqrt(((i * 0.754877 + offset) % 1) * 0.72 + 0.28);
      const p = { x: Math.cos(a) * reach, z: Math.sin(a) * reach };
      if (!fits(p, r, gap)) continue;
      found.push(p);
      taken.push({ ...p, r });
    }
    return found;
  };
  const trees = scatter(110, 0.35, 1.5, 0.7).map((p, i) => ({ ...p, r: 0.35, size: 0.85 + (i % 4) * 0.12, turn: i * 2.4 }));
  const flowers = scatter(260, 0.5, 0.2, 2.1).map((p, i) => ({ ...p, turn: i * 1.7, size: 0.8 + (i % 3) * 0.2, tone: i % 3 }));
  return { trees, flowers };
}

/** 街並みの配置と、当たり判定の円。 */
function town(network, circuits, half) {
  const lamps = LAMPS.map(([from, to, t, left]) => {
    const { x, z } = network.roadside(from, to, t, left);
    return { x, z, r: 0.2 };
  });
  const ponds = PONDS.flatMap(({ x, z, rx, rz }) => {
    const r = rz * 0.92;
    return across(Math.ceil((rx - r) / (r * 0.5)) + 2, rx - r).map((dx) => ({ x: x + dx, z, r }));
  });
  const solids = [
    ...HOUSES.map(({ x, z, r }) => ({ x, z, r })),
    ...PROPS.flatMap(({ x, z, solid }) => solid.map(({ dx, dz, r }) => ({ x: x + dx, z: z + dz, r }))),
    ...[...lamps, ...LANTERNS].map(({ x, z, r }) => ({ x, z, r })),
    ...ponds,
    { x: RESERVED.tower.x, z: RESERVED.tower.z, r: BASE_RADIUS },
  ];
  const { boulevard, shopping, tower, busStops, alleys } = RESERVED;
  const keepOut = (p, r) => [shopping, ...Object.values(alleys), ...FIELDS, ...LOTS].some((box) => inRect(p, box, r + 0.3))
    || distanceToLine(p, [boulevard.from, boulevard.to]) < boulevard.halfWidth + r
    || [tower, ...busStops.map((stop) => ({ ...stop, r: 1.6 })), ...FLOWERBEDS].some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.r + r)
    || PONDS.some(({ x, z, rx, rz }) => Math.hypot((p.x - x) / (rx + 1.2 + r), (p.z - z) / (rz + 1.2 + r)) < 1)
    || distanceToLine(p, CREEK) < 1.2 + r;
  const green = greenery(network, circuits, half, solids, keepOut);
  // 散らし方を変えると町じゅうの木が並び替わるので、隠れた場所のまわりの分だけをあとから抜く
  const [trees, flowers] = [green.trees.filter((tree) => !nearNook(tree)), green.flowers];
  return {
    houses: HOUSES, props: PROPS, lamps, lanterns: LANTERNS, ponds: PONDS, creek: CREEK,
    fields: FIELDS, lots: LOTS, flowerbeds: FLOWERBEDS, trees, flowers,
    transitions: transitions(), reserved: RESERVED, districts: DISTRICTS, signalPosts: SIGNAL_POSTS,
    // 柱を木や花より先に数えると、町じゅうの木の並びが変わるので、ここで足す
    solids: [...solids, ...trees.map(({ x, z, r }) => ({ x, z, r })), ...SHOPPING_SOLIDS, ...SIGNAL_POSTS.map(({ x, z, r }) => ({ x, z, r }))],
  };
}

/** half（半分の幅）まで広げた草原。いまの道、建物、依頼の場所は変えない。60m以下なら、そのまま返す。 */
export function widen(area, half) {
  if (half <= HALF_SIZE) return area;
  const outer = outerRoads(area, half);
  const network = networkOf({ ...outer.nodes, ...area.nodes }, [...area.roads, ...outer.roads]);
  const circuits = [...area.circuits, ...createCircuits(CIRCUITS)];
  const outskirts = town(network, circuits, half);
  const plants = [
    ...hedge(half),
    ...outer.roads.reduce((kept, { points }) => clearOf(kept, points), area.plants.filter(({ fence }) => !fence)),
  ];
  return {
    ...area, ...network, signals: SIGNALS, half, circuits, plants, solids: [...area.solids, ...outskirts.solids, ...WALLS], outskirts,
    landmarks: [...area.landmarks, ...STOREFRONTS],
    // 後ろに足す。順番の依頼の4番目になる
    missions: [...area.missions, TIME_TRIAL],
    ponds: [...area.ponds, ...outskirts.ponds],
    // 通路は外周の道から始める。真ん中の出口から引くと、そこから外周までの道と二重になる
    exits: Object.fromEntries(Object.keys(SIDES).map((side) => [side, side])),
    // 道が延びた分、町の車と住人を足す
    traffic: area.traffic + Math.round((half - HALF_SIZE) / 15),
    villagers: area.villagers + CIRCUITS.length,
    paintMap(c, disc) {
      const fill = ({ minX, maxX, minZ, maxZ }, color) => {
        c.fillStyle = color;
        c.fillRect(minX, minZ, maxX - minX, maxZ - minZ);
      };
      for (const box of outskirts.fields) fill(box, "#d9bd8a");
      for (const box of outskirts.lots) fill(box, "#d8d2c4");
      fill(RESERVED.shopping, "#ead9ae");
      disc(RESERVED.tower.x, RESERVED.tower.z, 2.4, 2.4, "#e9765f");
      for (const { x, z, r } of outskirts.flowerbeds) disc(x, z, r, r, "#f4c3cf");
      for (const { x, z, r, color } of outskirts.houses) disc(x, z, r, r, color);
      for (const { x, z } of outskirts.trees) disc(x, z, 1.1, 1.1, "#8dba74");
      for (const { kind, x, z } of outskirts.props) if (["barn", "mill", "windmill", "gazebo"].includes(kind)) disc(x, z, 1.9, 1.9, "#b9805a");
    },
  };
}
