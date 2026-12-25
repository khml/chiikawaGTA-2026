// 水車の里。森の北の通路から入る。池の水が水路を東へ流れて水車を回し、東の端の道は川の船着き場へ続く。
import { SIZES } from "../../area-sizes.ts";
import type { Circle, Point } from "../../movement.ts";
import { residents, riverMissions } from "./errands.ts";
import {
  bakeryClear, ENTRY, farmNetwork, farmPlants, farmSolids, LANDMARKS, OLD_HALF, parkingOf,
} from "./farm-plan.ts";
import { PARKING_OFFSET, createCircuits, createNetwork, outward } from "../../layout.ts";
import { clearOf, hedge, missionSpots, passageHedge, scatter, solidsOf } from "../../scenery.ts";

const side = "north";
const half = SIZES.village;
// 森の北の出口の真北に通路を引く。通路の中心をいつもの場所にすると、森の北のきのこの家にかかる
const passageShift = 7;
const entry = outward(side, -21, passageShift);

const network = createNetwork({
  entry: [entry.x, entry.z], southwest: [-17, 14], west: [-19, -6], north: [-2, -19], east: [13, -11], southeast: [17, 8],
}, [
  ["entry", "southwest", 1.5], ["southwest", "west", 1.5], ["west", "north", 1.5], ["north", "east", 1],
  ["east", "southeast", 1.5], ["southeast", "entry", 1.5],
]);
const { roadside } = network;

/** 水車へ水をためる池。 */
export const millPond = { x: -10.5, z: 1, rx: 3.6, rz: 3 };

/** 池から東の川へ流れる水路。z はまっすぐで、道を渡る所と小さな橋の所は歩いて通れる。 */
export const canal = { z: 1, from: -7.2, to: half + 1, half: 1, footbridge: 6, roadBridge: 17 };

/** 水車。軸は南北で、南の町の入口から車輪の正面が見える。 */
export const wheel = { x: -3, z: 1, radius: 1.9 };

/** 東の端の、船着き場へ出る口。囲いの茂みをここだけ空ける（川の側の桟橋とつながる）。 */
export const pierGate = { x: half, z: half - 10, from: half - 14, to: half - 6 };

/** 道から船着き場への小道。 */
export const pierPath = [{ x: 17, z: 9 }, { x: 20, z: 17 }, { x: half - 5, z: half - 10.5 }, { x: pierGate.x, z: pierGate.z }];

const WATER_R = 0.9;
/** 端を含めて、間が空かないように円を並べる。 */
const stretch = (from: number, to: number): Circle[] => {
  const count = Math.ceil((to - from) / 1.3);
  return Array.from({ length: count + 1 }, (_, i) => ({ x: from + ((to - from) * i) / count, z: canal.z, r: WATER_R }));
};

/** 水に入れないようにする当たり判定。橋の両側は、橋の幅と道の幅だけ空ける。 */
export const water: Circle[] = [
  ...stretch(canal.from, canal.footbridge - 2.4),
  ...stretch(canal.footbridge + 2.4, canal.roadBridge - 3.9),
  ...stretch(canal.roadBridge + 4.1, half - 1.5),
  ...[[-12, 0.2], [-9.4, 0.2], [-12, 1.9], [-9.4, 1.9], [-10.7, -0.2], [-10.7, 2.2]].map(([x, z]) => ({ x, z, r: 1.5 })),
];

const circuits = createCircuits([{ x: 2.5, z: 10, rx: 6, rz: 3.6 }, { x: 7, z: -6.3, rx: 2.8, rz: 2.8 }]);
const parking = [roadside("entry", "southwest", 0.5, -PARKING_OFFSET), roadside("east", "southeast", 0.78, PARKING_OFFSET)];

const house = (x: number, z: number, face: number, color: string) => ({ kind: "house", x, z, face, color, r: 1.6 });
const landmarks = [
  { kind: "mill", x: -2.3, z: -3, r: 2.4, face: Math.PI * 0.3, color: "#5d8f86", room: "mill" },
  house(-10, 23, Math.PI - 0.3, "#f3a6b4"),
  house(16, 22, Math.PI + 0.3, "#f5cd6b"),
  house(-13, -20, 0.6, "#8fc3e6"),
  house(15, -21, -0.5, "#c3aee6"),
  { kind: "well", x: 2.5, z: 10, r: 0.9, face: 0 },
  { kind: "cart", x: 2.6, z: -5.4, r: 0.8, face: 0.5 },
  { kind: "sign", x: 3.4, z: 23.5, r: 0.3, face: 0, text: "水車の里" },
  { kind: "sign", x: 24.5, z: 15.5, r: 0.3, face: -Math.PI / 2, text: "船着き場" },
  { kind: "bench", x: -6.5, z: 5.6, r: 0.7, face: Math.PI },
  { kind: "scarecrow", x: -11, z: -9, r: 0.5, face: 0.4 },
  ...[[-3, 6], [3, 15.5], [-9, 13], [4, -1.8], [11, -2], [22, 14.5]].map(([x, z]) => ({ kind: "lantern", x, z, r: 0.2, face: 0 })),
];

const spot = (x: number, z: number) => ({ x, z });
/** 水辺に落ちた花びら。水路の両側を歩いて回る。 */
const petals = [spot(-7, 4.2), spot(0, 4), spot(9, -1.8), spot(10.5, 4.2), spot(-12, 6)];

const missions = [
  {
    title: "ひきたての粉はこび", start: spot(1.5, 4), seconds: 90, reward: 150,
    stages: [
      { text: "水車小屋のそばで、粉ぶくろを2つ積もう", short: "粉ぶくろ2つ", kind: "flour", targets: [roadside("entry", "southwest", 0.3, -0.8), roadside("north", "east", 0.6, -0.8)] },
      { text: "東の家へ、粉を届けよう", short: "東の家へ", carry: true, targets: [spot(14, 18)] },
    ],
  },
  {
    title: "水辺の花びら拾い", start: spot(-4, 4.2), seconds: 100, reward: 120,
    stages: [{ text: "水路のまわりで、花びらを集めよう", short: "花びらを5つ", kind: "petal", onFoot: true, targets: petals }],
  },
];

const along = (points: Point[]) => points.slice(1).flatMap((b, i) => {
  const a = points[i];
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.5);
  return Array.from({ length: steps + 1 }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / steps, z: a.z + ((b.z - a.z) * k) / steps, r: 1.6 }));
});

/** 野菜の畑。通れるが、木や茂みは置かない。 */
export const fields = [{ x: -13.5, z: -9.5, r: 2.4 }, { x: -13, z: 8.5, r: 2.6 }, { x: 21, z: -9, r: 3 }, { x: -23.5, z: 3, r: 2.2 }];

const clear = [
  ...parking.map((p) => ({ ...p, r: 2 })),
  ...missionSpots(missions).map((p) => ({ ...p, r: 1.3 })),
  ...water.map(({ x, z }) => ({ x, z, r: 1.6 })),
  ...along(pierPath), ...fields, ...bakeryClear,
  // 水車の正面と、水車小屋の戸の前は空けて、南から里の眺めが通るようにする
  { x: wheel.x, z: 5, r: 3 }, { x: 0.5, z: -0.5, r: 2.5 },
];

// 東の端の船着き場への口は、茂みを置かない。口の両脇は端まで茂みを足し、茂みの外側へ回り込めないようにする
const gateBush = (x: number, z: number) => ({ kind: "bush", fence: true, x, z, r: 1.7, turn: x, solid: 1.6 });
const gateSides = [[-0.8, -15.6], [-6.4, -4.4], [-3.8, -4.2], [-1, -4.2]].map(([x, z]) => gateBush(half + x, half + z));
const ring = [...hedge(half), ...passageHedge(side, half).map((bush) => ({ ...bush, x: bush.x + passageShift }))]
  .filter(({ x, z, solid }) => !(x > half - 8 && z + solid > pierGate.from && z - solid < pierGate.to));
// 里を広げると囲いの曲がり方が変わり、口の脇の茂みとの間に、人の通れる隙間ができる
const between = [gateSides[0], gateSides[1]].flatMap((end) => {
  const away = (p: Point) => Math.hypot(p.x - end.x, p.z - end.z);
  const last = ring.reduce((a, b) => (away(b) < away(a) ? b : a));
  const steps = Math.ceil(away(last) / 3.4);
  return Array.from({ length: steps - 1 }, (_, i) => (i + 1) / steps)
    .map((t) => gateBush(last.x + (end.x - last.x) * t, last.z + (end.z - last.z) * t));
});
const fences = [...ring, ...gateSides, ...between];
/** 広げる前からある、真ん中の60m四方。外側の物が、ここの物をふさがないことを確かめるのにも使う。 */
export const heart = { ...network, circuits, landmarks, parking, missions };
const wide = farmNetwork(network);
const grove = scatter({ ...network, half: OLD_HALF, circuits, landmarks }, [
  { kind: "tree", count: 30, r: 1, solid: 0.4 }, { kind: "bush", count: 16, r: 0.8 }, { kind: "rock", count: 8, r: 0.55 },
], clear);
// 散らし直すと、いまの木の場所が変わる。外へ延ばした道にかかる物だけを除く
const greenery = [
  ...wide.roads.slice(network.roads.length).reduce((left, { points }) => clearOf(left, points), grove),
  ...farmPlants(wide, circuits, [...clear, ...parkingOf(wide).map((p) => ({ ...p, r: 2 }))]),
];

export const village = {
  id: "village", name: "水車の里", side, beyond: "forest", passageShift, entry: ENTRY, ...wide, half,
  /** 囲いの外へ続けるために、わざと茂みを空けた所（中心が原点の丸）。 */
  openings: [{ x: pierGate.x, z: pierGate.z, r: 9 }],
  doorstep: roadside("southeast", "entry", 0.6, -0.8),
  circuits, parking: [...parking, ...parkingOf(wide)], ponds: [], landmarks: [...landmarks, ...LANDMARKS], plants: [...fences, ...greenery],
  bugPlace: "riverside", adventures: riverMissions,
  solids: [...solidsOf(landmarks), ...farmSolids, ...water],
  residents, missions, villagers: 5, traffic: 2,
  lines: [
    "水車の音、ねむくなるね", "水が、きらきらしてる", "粉のいいにおい…",
    "舟でも来られるんだよ", "橋を渡るの、たのしいね", "お花が、流れに揺れてる",
  ],
  mapColor: "#c2da93",
  paintMap(c: CanvasRenderingContext2D, disc: (x: number, z: number, rx: number, rz: number, color: string) => void) {
    c.fillStyle = "#8fd0e2";
    c.fillRect(canal.from, canal.z - canal.half, half - canal.from, canal.half * 2);
    disc(millPond.x, millPond.z, millPond.rx, millPond.rz, "#8fd0e2");
  },
};
