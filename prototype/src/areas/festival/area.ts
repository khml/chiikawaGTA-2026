// お祭り広場。東にあり、サーカス小屋を囲む輪の道で旗めぐりレースをする。
import { BASE, SIZES } from "../../area-sizes.ts";
import type { Point } from "../../movement.ts";
import type { Mission, Play, Player } from "../../missions.ts";
import { ARCH_HALF, PARKING_OFFSET, ROAD_WIDTH, SIDES, createCircuits, createNetwork, distanceToLine, outward } from "../../layout.ts";
import { VILLAGER_RADIUS } from "../../villagers.ts";
import { FRONT, PAY, perform, SONGS } from "./concert.ts";
import { across, clearOf, hedge, type Landmark, missionSpots, passageHedge, scatter, solidsOf } from "../../scenery.ts";
import { lingering, NEEDS } from "../../talents.ts";
import { boardingSpot, SOLID_RADIUS } from "./carousel.ts";
import { CAROUSEL, LAMPS, parkingOf, parkNetwork, PROMENADE, RESTS, WALKS } from "./park.ts";

const side = "east";
const half = SIZES.festival;
const entry = outward(side, -21);

/** 広げる前からある道。前からある植物の並びを変えないよう、散らすときはこの道だけを見る。 */
const core = createNetwork({
  entry: [entry.x, entry.z], northwest: [-15, -15], north: [2, -18], northeast: [16, -13],
  southeast: [16, 13], south: [1, 18], southwest: [-15, 16],
}, [
  ["entry", "northwest", 1.6], ["northwest", "north", 1.4], ["north", "northeast", 1.4], ["northeast", "southeast", 2],
  ["southeast", "south", 1.4], ["south", "southwest", 1.3], ["southwest", "entry", 1.6],
]);
const network = parkNetwork(core);
const { roadside } = network;

export const plaza = { x: 0.5, z: -0.5, r: 9.6 };
export const ferris = { x: 23.5, z: 0, radius: 6, hub: 7.7, gondolas: 8 };
/** 通路の上に立てる入口の門。柱が茂みに食い込まないよう、通路の茂みどうしの間に立てる。 */
export const gate = { ...outward(side, -(half + 2.2)), heading: Math.atan2(SIDES[side].x, SIDES[side].z), half: ARCH_HALF };

const circuits = createCircuits([
  { x: -9.5, z: 9, rx: 3.4, rz: 3 }, { x: 10, z: 8, rx: 2.8, rz: 3.4 }, { x: -8.8, z: -10.6, rx: 2.8, rz: 1.8 },
]);
const parking = [
  roadside("entry", "northwest", 0.3, -PARKING_OFFSET), roadside("south", "southwest", 0.45, -PARKING_OFFSET), ...parkingOf(network),
];

const facingPlaza = (x, z) => Math.atan2(plaza.x - x, plaza.z - z);
const stalls = [
  { x: -8.4, z: -3.8, food: "candy", name: "わたあめ", color: "#f48fb1" },
  { x: 9.3, z: -6.6, food: "apple", name: "りんごあめ", color: "#ef6a5b" },
  { x: -2.2, z: 10, food: "crepe", name: "クレープ", color: "#6fc3df" },
].map((stall) => ({ kind: "booth", r: 1.3, face: facingPlaza(stall.x, stall.z), ...stall }));

/** 屋台の売り場の前。品の名前は、屋台の food と同じ。 */
const meals = stalls.map(({ x, z, face, food }) => ({
  dish: food, x: x + Math.sin(face) * 1.8, z: z + Math.cos(face) * 1.8, look: { x, z },
}));

const tents = ([
  [-8, -23.2, "#f48fb1"], [10.5, -22.6, "#8fd19e"], [-22.6, -12, "#ffd166"], [-7, 23.6, "#9fc5f8"],
  [11, 22.6, "#c3a6e8"], [-22.4, 13.5, "#f6a96b"], [8.4, 2.4, "#7fd0c8"], [6, -12, "#ffd166"], [7, 12.6, "#c3a6e8"],
] as [x: number, z: number, color: string][]).map(([x, z, color]) => ({ kind: "tent", x, z, r: 1.3, color, face: facingPlaza(x, z) }));

/** 演奏会の舞台。客席のある南を向く。deck は床の高さ。 */
export const stage = { x: 1.5, z: -11.5, r: 2.2, deck: 0.3 };

const landmarks: Landmark[] = [
  { kind: "stage", x: stage.x, z: stage.z, r: stage.r, face: 0 },
  { kind: "circus", x: plaza.x, z: plaza.z, r: 4.6, face: -Math.PI / 2 },
  { kind: "ferris", x: ferris.x, z: ferris.z, r: 4, color: "#f48fb1" },
  { kind: "cart", x: -9, z: 2.6, r: 0.9, face: -0.9, color: "#ffd166", id: "cart", breaks: "bush" },
  ...stalls, ...tents,
];

/** 旗のひも飾りを張る柱。広場を囲む。 */
export const poles = [20, 65, 115, 160, 228, 292, 338].map((degrees) => {
  const a = (degrees * Math.PI) / 180;
  return { x: plaza.x + Math.cos(a) * plaza.r, z: plaza.z + Math.sin(a) * plaza.r };
});

export const LAPS = 2;
/** 道の幅いっぱいを通れば、旗をくぐったことになる半径。 */
const FLAG_RADIUS = ROAD_WIDTH / 2 + 0.7;

/** 旗めぐりレース。flags を順に LAPS 周する。車に乗っている間だけ旗が進む。 */
export function flagRace(flags: Point[]): Play {
  const course = Array.from({ length: LAPS }, () => flags).flat();
  let passed = 0;
  let driving = false;
  // 目印は物の入れ替わりで形が変わるので、旗を取るたびに新しく作る
  const marks = () => course.slice(passed, passed + 2).map((flag, i) => (i
    ? { ...flag, kind: "festivalNext", hidden: true }
    : { ...flag, kind: passed === course.length - 1 ? "festivalGoal" : "festivalFlag" }));
  let targets = marks();
  return {
    get targets() {
      return targets;
    },
    get text() {
      if (!driving) return "車に乗ろう";
      const lap = Math.floor(passed / flags.length) + 1;
      return `${lap}/${LAPS}周目 旗${(passed % flags.length) + 1}/${flags.length}をくぐろう`;
    },
    get short() {
      if (!driving) return "車に乗る";
      return `${Math.floor(passed / flags.length) + 1}周目 旗${(passed % flags.length) + 1}/${flags.length}`;
    },
    update(dt: number, player: Player) {
      driving = player.driving;
      const flag = course[passed];
      if (!driving || Math.hypot(player.x - flag.x, player.z - flag.z) >= FLAG_RADIUS) return null;
      passed++;
      if (passed === course.length) return { type: "done" };
      targets = marks();
      return { type: "progress", text: passed % flags.length ? `旗ゲット！ あと${course.length - passed}こ` : "次の周へ！" };
    },
  };
}

// 最後の旗は、停めた車の少し先。そこがゴールになる
const flags = [
  roadside("northwest", "north", 0.6), roadside("northeast", "southeast", 0.3), roadside("southeast", "south", 0.4),
  roadside("southwest", "entry", 0.25), roadside("entry", "northwest", 0.65),
];

const balloonSpots = [
  [-12.5, -6], [-3, -12.5], [11.5, -0.5], [4.5, 9.5], [-5.5, 6], [-9.5, 14], [12.5, 13], [-12, -10.5],
].map(([x, z]) => ({ x, z, kind: "festivalBalloon" }));

/** 曲は、最後まで演奏するたびに入れ替える。ボタンが1つなので、選ぶ画面は置かない。 */
function concert() {
  let turn = 0;
  return ([spot]: Point[]) => perform(SONGS[turn % SONGS.length], { x: spot.x, z: spot.z - FRONT, deck: stage.deck }, () => turn++);
}

const stageFront = { x: stage.x, z: stage.z + FRONT };

const missions: Mission[] = [
  {
    title: "旗めぐりレース", start: { x: -15.5, z: 0.6 }, seconds: 180, reward: 250,
    stages: [{ text: "車に乗って、旗を順番に回ろう", short: "車で旗を回る", targets: flags, play: flagRace, noFly: true }],
  },
  {
    title: "風船あつめ", start: { x: -7.2, z: 3.6 }, seconds: 130, reward: 180,
    stages: [
      { text: "飛んだ風船を8こ、歩いてあつめよう", short: "風船を8こ集める", onFoot: true, radius: 0.9, targets: balloonSpots },
      { text: "風船屋さんに返そう", short: "風船屋に返す", onFoot: true, radius: 1, targets: [{ x: -7.6, z: 1.8 }] },
    ],
  },
  {
    title: "演奏会", spot: true, start: stageFront, reward: PAY.min,
    stages: [{ text: "曲に合わせて演奏しよう", short: "印で押す", targets: [stageFront], play: concert() }],
  },
];

const clear = [
  ...parking.map((p) => ({ ...p, r: 2 })), ...missionSpots(missions).map((p) => ({ ...p, r: 1.1 })),
  ...poles.map((p) => ({ ...p, r: 0.4 })),
  // 屋台の前は、近づいて眺められるように空ける
  ...stalls.map(({ x, z, face }) => ({ x: x + Math.sin(face) * 1.8, z: z + Math.cos(face) * 1.8, r: 1 })),
];
// うさぎの身軽さを使う依頼。草木の並びを変えないよう、よける場所を決めたあとに足す
const caught = [[-6, 4], [-10, -1], [-6, -6], [6, 6.5], [11, 2.5], [0, 8]]
  .map(([x, z]) => ({ x, z, kind: "festivalBalloon" }));
missions.push({
  title: "ひっかかった風船", start: { x: -11.5, z: 4 }, seconds: 100, reward: 150,
  stages: [{
    text: "風船は高く跳ぶか、下で引いて取ろう", short: "風船を取る", onFoot: true, noFly: true, targets: caught,
    play: lingering({ need: NEEDS.reachUp, text: "風船は高く跳ぶか、下で引いて取ろう", short: "風船を取る", done: "取れた！" }),
  }],
});

const land = { ...core, circuits, landmarks };
const outer = scatter(land, [
  { kind: "tree", count: 16, r: 0.9, solid: 0.32 }, { kind: "bush", count: 6, r: 0.9 },
], [...clear, plaza, { x: -2, z: 0, r: 15 }]);
const trimmings = scatter(land, [
  { kind: "balloons", count: 10, r: 0.55, solid: 0.18 }, { kind: "tub", count: 20, r: 0.5 },
], [...clear, ...outer, { x: plaza.x, z: plaza.z, r: 9 }, { x: -15.5, z: 0.6, r: 5 }]);

/** 遊歩道の道筋を、植物がふさがないための点。 */
const trail = PROMENADE.points.flatMap((a, i) => {
  const b = PROMENADE.points[Math.min(i + 1, PROMENADE.points.length - 1)];
  return [0, 0.25, 0.5, 0.75].map((t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, r: 1.2 }));
});
const park = [
  { x: CAROUSEL.x, z: CAROUSEL.z, r: SOLID_RADIUS }, { ...boardingSpot(CAROUSEL, CAROUSEL.face), r: 1.6 }, ...LAMPS, ...RESTS,
];
const allCircuits = [...circuits, ...WALKS];
const newRoads = network.roads.filter((road) => !core.roads.includes(road));
const kept = newRoads.reduce((left, { points }) => clearOf(left, points), [...outer, ...trimmings])
  .filter((p) => [...park, ...trail].every((o) => Math.hypot(o.x - p.x, o.z - p.z) > o.r + p.r)
    && allCircuits.every(({ points }) => distanceToLine(p, points) > p.r + VILLAGER_RADIUS + 0.2));
/** 草原からの通路を降りて、入口の分かれ目まで走る所。 */
const approach = Array.from({ length: half - (BASE.festival - 9) + 1 }, (_, i) => ({ ...outward(side, -(BASE.festival - 9 + i)), r: 4 }));
/** 広げた所の木立と花。通りと通りの間が、芝だけにならないようにする。 */
const grove = scatter({ ...network, half, circuits: allCircuits, landmarks }, [
  { kind: "tree", count: 22, r: 1, solid: 0.35 }, { kind: "bush", count: 12, r: 0.9 }, { kind: "tub", count: 8, r: 0.5 },
  // 中の丸は、いまの広場を丸ごと覆う。植物を足すと、前からの眺めが変わる
], [...clear, ...park, ...trail, ...kept, ...approach, { x: 0, z: 0, r: BASE.festival + 2 }]);

const plants = [...hedge(half), ...passageHedge(side, half), ...kept, ...grove];

const solids = [
  // 観覧車は細長いので、円を並べて囲む
  ...solidsOf(landmarks.filter(({ kind }) => kind !== "ferris")),
  ...across(5, 3).map((d) => ({ x: ferris.x, z: ferris.z + d, r: 1.6 })),
  ...poles.map((p) => ({ ...p, r: 0.16 })),
  ...[...LAMPS, ...RESTS].map(({ x, z, r }) => ({ x, z, r })),
  ...[-1, 1].map((edge) => ({
    x: gate.x + Math.cos(gate.heading) * gate.half * edge, z: gate.z - Math.sin(gate.heading) * gate.half * edge, r: 0.22,
  })),
];

export const festival = {
  id: "festival", name: "お祭り広場", side, entry: "entry", ...network, half,
  /** よそのエリアから届く荷物の受け取り場所と、よそのエリアへの配達。 */
  doorstep: roadside("northwest", "north", 0.5, 0.8),
  errand: { to: "field", item: "りんごあめ", title: "お祭りの差し入れ", start: roadside("entry", "northwest", 0.5, 0.8), seconds: 160, reward: 190 },
  circuits: allCircuits, parking, ponds: [], landmarks, plants, solids, meals, missions, villagers: 6, traffic: 2,
  lines: [
    "お祭りだ〜！", "わたあめ、ふわふわだよ", "観覧車、まわってるね",
    "レース、がんばって！", "サーカス、はじまるかな", "風船、とんじゃった",
  ],
  mapColor: "#cfe0a4",
  paintMap(c: CanvasRenderingContext2D, disc: (...args: any[]) => void) {
    disc(plaza.x, plaza.z, plaza.r, plaza.r, "#fbe3c4");
  },
};
