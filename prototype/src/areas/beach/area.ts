// 海辺。南にあり、砂浜と桟橋、沖に島が見える。
import { SIZES } from "../../area-sizes.ts";
import { trialRoads } from "../trial-roads.ts";
import type { Mission } from "../../missions.ts";
import { PARKING_OFFSET, createCircuits, createNetwork, outward } from "../../layout.ts";
import { across, hedge, missionSpots, passageHedge, scatter, solidsOf } from "../../scenery.ts";
import { WADE_WIDTH } from "../../sea.ts";
import { shellDiving } from "./diving.ts";
import { isletTreasure } from "./islet.ts";
import { treasureHunt } from "./treasure.ts";
import { lingering, NEEDS } from "../../talents.ts";

const side = "south";
const half = SIZES.beach;
const entry = outward(side, -21);

const network = createNetwork({
  entry: [entry.x, entry.z], northeast: [20, -13], southeast: [19, 4], middle: [0, 3], southwest: [-19, 4], northwest: [-20, -13],
}, [
  ["entry", "northeast", -1.6], ["northeast", "southeast", 1.4], ["southeast", "middle", -1.2],
  ["middle", "southwest", 1.2], ["southwest", "northwest", 1.4], ["northwest", "entry", 1.6], ["entry", "middle", 1.3],
]);
const { roadside } = network;

/** 波打ち際の位置。ここから南は海。 */
export const shoreAt = (x: number) => 17 + 1.1 * Math.sin(x * 0.22) + 0.4 * Math.sin(x * 0.61);

const pier = { x: 10, half: 1.5, from: 15, to: 25 };
/** 桟橋の先の、はしごを掛けて手すりを開けた幅（中心から）。 */
export const LADDER_HALF = 0.8;
/** 泳げる範囲の端。浮きの付いたロープを張る。両わきは、囲いの茂みのすき間から裏へ回れない位置にする。 */
export const rope = { x: 25.6, z: 28.2 };
/**
 * 泳げる範囲の外をふさぐ帯の厚みと、その外側の端。海の全部を1つの四角でふさぐと、海辺を広げたときに、
 * 近くの物だけを調べる当たりの計算（near-walls.ts）が届く広さを超える。
 */
const SEA_WALL = 4.4;
const seaWall = { x: Math.min(half, rope.x + SEA_WALL), z: Math.min(half, rope.z + SEA_WALL) };
/** 沖の小島。海の家で浮き輪を借りてすぐ渡れるよう、桟橋の東側に置く。 */
export const islet = { x: 19.5, z: 24.8, rx: 4, rz: 2.4 };
const isletPlants = [
  { kind: "palm", x: 16.9, z: 25.7, r: 0.85, turn: 2.6, solid: 0.26 },
  { kind: "rock", x: 22.3, z: 25.4, r: 0.6, turn: 0.8, solid: 0.55 },
  { kind: "hibiscus", x: 19.6, z: 26.3, r: 0.5, turn: 0, solid: 0.46 },
];
/** 小島の、宝が埋まる印。clue は、そばにある物の名前。 */
export const digSpots = [
  { x: 17.2, z: 24.2, clue: "ヤシの木" }, { x: 22, z: 24, clue: "岩" }, { x: 19.6, z: 24.9, clue: "赤い花" },
];

/** 通路の途中の小川と、そこに渡した橋。 */
const bridge = { x: entry.x, z: -(half + 10), half: 4.8, length: 9 };

const circuits = createCircuits([
  { x: 9.6, z: -7.4, rx: 4.4, rz: 3.6 }, { x: -11, z: -7.2, rx: 4.4, rz: 3.6 }, { x: -11.5, z: 10.6, rx: 5, rz: 1.8 },
]);
const parking = [roadside("middle", "southeast", 0.5, PARKING_OFFSET), roadside("northwest", "entry", 0.5, -PARKING_OFFSET)];

const landmarks = [
  { kind: "seahouse", x: 18, z: 11.2, r: 2, face: Math.PI - 0.3 },
  { kind: "boat", x: -21.4, z: 11.6, r: 1.5, face: 0.7 },
  { kind: "campfire", x: 1, z: 9.8, r: 0.6, id: "campfire", breaks: "small" },
  { kind: "castle", x: 5.6, z: 12.8, r: 0.75, id: "castle", breaks: "small" },
  { kind: "parasol", x: -3.4, z: 13, r: 0.4, color: "#f28b82", id: "parasol0", breaks: "small" },
  { kind: "parasol", x: 13.6, z: 13.4, r: 0.4, color: "#62b8d8", id: "parasol1", breaks: "small" },
  { kind: "parasol", x: -17.4, z: 13.6, r: 0.4, color: "#f5c95c", id: "parasol2", breaks: "small" },
  { kind: "house", x: 10, z: -7.2, r: 1.6, color: "#7fc7d9", face: 0.4 },
  { kind: "house", x: -11, z: -7.2, r: 1.6, color: "#f3a78c", face: -0.3 },
];

const shells = [
  [-6.5, 14.6], [-9.4, 13.9], [-14.6, 14.4], [-19.2, 8.4], [-5.2, 9.2],
  [-1.4, 14.9], [3.2, 14.3], [7.6, 10.4], [12.4, 10.2], [15.6, 14.6],
].map(([x, z]) => ({ x, z }));

/** 宝が埋まる候補。西、中央、東の順に4つずつ（treasure.ts の約束）。 */
export const treasureSpots = [
  [-18, 9.6], [-14, 13.8], [-13, 8.4], [-8, 13.6],
  [-5.6, 9.4], [-5, 12.6], [-1, 13.8], [4.8, 9.8],
  [7.6, 13.4], [8.6, 9.2], [12.8, 8], [15.4, 14],
].map(([x, z]) => ({ x, z, hidden: true }));

/** 貝もぐりの泡。小島と重ならない、桟橋の西側に置く。 */
const bubbles = [
  [-17, 25], [-14.2, 23.2], [-11.4, 25.6], [-8.8, 23], [-6, 25.8], [-3.4, 23], [-0.6, 25.4], [2.2, 24.6],
].map(([x, z]) => ({ x, z }));

const missions: Mission[] = [
  {
    title: "貝ひろい", start: { x: -2.6, z: 7.6 }, seconds: 80, reward: 200,
    stages: [{ text: "砂浜の貝がらを10こ、歩いてひろおう", short: "貝を10こひろう", kind: "shell", onFoot: true, radius: 0.8, targets: shells }],
  },
  {
    title: "うきわのお届け", start: roadside("middle", "southeast", 0.2, 0.8), seconds: 70, reward: 180,
    stages: [
      { text: "海の家でうきわを受け取ろう", short: "海の家へ", targets: [roadside("middle", "southeast", 0.86, -0.8)] },
      { text: "およぎたい3人に届けよう", short: "3人に届ける", carry: true,
        targets: [roadside("southwest", "northwest", 0.5, 0.8), roadside("entry", "northeast", 0.55, 0.8), roadside("middle", "southwest", 0.6, 0.8)] },
    ],
  },
  {
    title: "貝もぐり", offshore: true, start: { x: -6.5, z: 13.7 }, seconds: 130, reward: 260,
    stages: [{ text: "水面の光る泡の上でもぐって、貝を8こ集めよう", short: "泡でもぐる", onFoot: true, targets: bubbles, play: shellDiving }],
  },
  {
    title: "小島の宝さがし", offshore: true, start: { x: 11, z: 12 }, reward: 300,
    stages: [{ text: "地図を見て、沖の小島の宝をほりだそう", short: "小島へ泳ぐ", onFoot: true, targets: digSpots, play: isletTreasure }],
  },
  {
    title: "夜の宝探し", night: true, start: { x: 3.2, z: 8.6 }, seconds: 150, reward: 300,
    stages: [{ text: "砂にうまった宝箱を3こ、歩いてさがそう", short: "宝箱を3こ探す", onFoot: true, targets: treasureSpots, play: treasureHunt }],
  },
];

const clear = [
  ...parking.map((p) => ({ ...p, r: 2 })), // 夜と沖の依頼の場所はよけない。よけると草木の並びが全部変わり、昼の景色まで変わる
  ...missionSpots(missions.filter(({ night, offshore }) => !night && !offshore)).map((p) => ({ ...p, r: 1.1 })),
  ...landmarks.filter(({ kind }) => kind === "parasol").map(({ x, z }) => ({ x, z, r: 1.4 })),
  ...across(5, 6).map((d) => ({ x: pier.x, z: 18 + d, r: 2.2 })),
];
// モモンガの滑空を使う依頼。草木の並びを変えないよう、よける場所を決めたあとに足す
const fluffs = [[-16, 10], [-12, 12], [-8, 10.5], [-4.5, 12.5], [2.5, 12], [6.5, 9]]
  .map(([x, z]) => ({ x, z, kind: "fluff" }));
missions.push({
  title: "風のわたげ", start: { x: -9, z: 7.5 }, seconds: 100, reward: 150,
  stages: [{
    text: "わたげは長く浮くか、下で待って取ろう", short: "わたげ集め", onFoot: true, noFly: true, targets: fluffs,
    play: lingering({ need: NEEDS.float, text: "わたげは長く浮くか、下で待って取ろう", short: "わたげ集め", done: "つかまえた！" }),
  }],
});

const land = { ...network, circuits, landmarks };
const inland = scatter(land, [
  { kind: "bush", count: 34, r: 0.95 }, { kind: "tree", count: 14, r: 0.9, solid: 0.32 },
], clear).filter(({ z }) => z < -1);
const palms = scatter(land, [
  { kind: "palm", count: 24, r: 0.85, solid: 0.26 }, { kind: "hibiscus", count: 26, r: 0.55 }, { kind: "rock", count: 8, r: 0.45 },
], [...clear, ...inland]).filter(({ x, z }) => z < shoreAt(x) - 1.6);

const plants = [
  // 海の側は、茂みの代わりに波打ち際で止める
  ...hedge(half).filter(({ x, z }) => z < shoreAt(x) + 1),
  ...passageHedge(side, half).filter(({ z }) => Math.abs(z - bridge.z) > bridge.length / 2),
  ...inland, ...palms, ...isletPlants,
];

const solids = [
  ...solidsOf(landmarks),
  // 海の中に円を並べた壁。桟橋のところだけ空ける。water の印で、だれを通すかが決まる（sea.ts）
  ...([["shore", 0], ["deep", WADE_WIDTH]] as const).flatMap(([water, out]) => across(half * 2 + 1, half)
    .filter((x) => Math.abs(x - pier.x) > pier.half + 0.6).map((x) => ({ x, z: shoreAt(x) + out + 0.9, r: 0.9, water }))),
  { minX: -seaWall.x, maxX: seaWall.x, minZ: rope.z, maxZ: seaWall.z },
  ...[[-seaWall.x, -rope.x], [rope.x, seaWall.x]].map(([minX, maxX]) => ({ minX, maxX, minZ: 17, maxZ: seaWall.z })),
  ...(half > seaWall.x ? [[-half, -seaWall.x], [seaWall.x, half]].map(([minX, maxX]) => ({ minX, maxX, minZ: 17, maxZ: 17 + SEA_WALL })) : []),
  ...[-1, 1].flatMap((edge) => across(21, (pier.to - pier.from) / 2).map((d) => ({
    x: pier.x + edge * (pier.half + 0.2), z: (pier.from + pier.to) / 2 + d, r: 0.3,
  })).filter(({ x, z }) => z > shoreAt(x) - 0.6)),
  // 先端は、はしごの所だけ泳ぐキャラを通す。車には閉じたまま
  ...across(5, pier.half).map((d) => ({ x: pier.x + d, z: pier.to, r: 0.45, water: "deep" })),
  ...[-1, 1].map((edge) => ({ x: pier.x + edge * (LADDER_HALF + 0.3), z: pier.to, r: 0.3 })),
  ...[-1, 1].flatMap((edge) => across(19, bridge.length / 2 + 0.4).map((d) => ({ x: bridge.x + edge * bridge.half, z: bridge.z + d, r: 0.3 }))),
];

const seahouse = landmarks.find(({ kind }) => kind === "seahouse");
/** 海の家の店先。浮き輪を借りて返す所。 */
const rental = {
  x: seahouse.x + Math.sin(seahouse.face) * (seahouse.r + 0.6), z: seahouse.z + Math.cos(seahouse.face) * (seahouse.r + 0.6),
};

export const beach = trialRoads({
  id: "beach", name: "海辺", side, entry: "entry", ...network, half,
  /** よそのエリアから届く荷物の受け取り場所と、よそのエリアへの配達。 */
  doorstep: roadside("entry", "northeast", 0.55, 0.8),
  errand: { to: "festival", item: "貝がらの飾り", title: "海からのおみやげ", start: roadside("entry", "middle", 0.35, -0.8), seconds: 150, reward: 330 },
  circuits, parking, ponds: [], landmarks, plants, solids, missions, pier, bridge, sea: { shoreAt, pier, rental, islet }, villagers: 6, traffic: 3,
  lines: [
    "海だ〜！", "貝がら、きれいだね", "桟橋の先まで行ってみた？",
    "島が見えるね", "すなのお城、つくったよ", "うきわ、ほしいなあ",
  ],
  mapColor: "#c4dd9b",
  paintMap(c: CanvasRenderingContext2D, disc: (...args: any[]) => void) {
    const strip = (from, to, color) => {
      c.beginPath();
      across(41, half).forEach((x) => c.lineTo(x, from(x)));
      across(41, half).reverse().forEach((x) => c.lineTo(x, to(x)));
      c.fillStyle = color;
      c.fill();
    };
    strip(() => 0, shoreAt, "#f6e6bd");
    strip(shoreAt, () => 60, "#6fcbd9");
    disc(islet.x, islet.z, islet.rx, islet.rz, "#f6e6bd");
    c.fillStyle = "#b98a5c";
    c.fillRect(pier.x - pier.half, pier.from, pier.half * 2, pier.to - pier.from);
    c.fillStyle = "#8fd0e2";
    c.fillRect(bridge.x - 9, bridge.z - 3.2, 18, 6.4);
  },
});
