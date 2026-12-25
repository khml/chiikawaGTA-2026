// 草むしりの野原。北にあり、中央の草むしり場を道が囲み、奥に風車が立つ。
import { SIZES } from "../../area-sizes.ts";
import type { Mission } from "../../missions.ts";
import { caveSolids } from "../../homes.ts";
import { PARKING_OFFSET, createCircuits, createNetwork, outward } from "../../layout.ts";
import { RANKS } from "../../notice-board.ts";
import { hedge, missionSpots, residentSpots, passageHedge, scatter, solidsOf } from "../../scenery.ts";
import { bossMission } from "./boss.ts";
import { hunting } from "./hunting.ts";
import { weeding } from "./weeding.ts";
import { MAZE, OUTER_SPOTS, PEN, penSolids, penThings, WIDE_LOOPS, WIDE_PARKING } from "./wide-plan.ts";

const side = "north";
const half = SIZES.field;
const entry = outward(side, -21);

const network = createNetwork({
  entry: [entry.x, entry.z], west: [-20, 8], northwest: [-18, -17], north: [1, -16.7], northeast: [17, -18], east: [21, 6],
}, [
  ["entry", "west", 0.6], ["west", "northwest", 0.6], ["northwest", "north", -0.2], ["north", "northeast", -0.2],
  ["northeast", "east", 0.5], ["east", "entry", 0.6],
]);
const { roadside } = network;

/** 草むしり場。抜ける草が見分けられるよう、背の高い草を生やさない。 */
export const field = { halfX: 11.6, halfZ: 9.1 };

/** 森のある方。追い払われた相手は、こちらへ逃げていく。 */
const toForest = { x: -1, z: 0.4 };

const COLUMNS = 7;
const ROWS = 6;
// 並び順がそのまま生える順になる。隣の升へ続けて生えないよう、升を11個ずつ飛ばす
export const spots = Array.from({ length: COLUMNS * ROWS }, (_, i) => {
  const cell = (i * 11) % (COLUMNS * ROWS);
  return {
    x: ((cell % COLUMNS) - (COLUMNS - 1) / 2) * 3.4 + Math.sin(cell * 7.3) * 0.6,
    z: (Math.floor(cell / COLUMNS) - (ROWS - 1) / 2) * 3.2 + Math.cos(cell * 5.1) * 0.5,
  };
});

const innerLoops = [
  { x: -14.6, z: 0, rx: 1.5, rz: 4.2 }, { x: 15, z: 2.4, rx: 1.8, rz: 4 }, { x: -1, z: -12.4, rx: 6, rz: 1.3 },
];
const circuits = createCircuits([...innerLoops, ...WIDE_LOOPS]);
const innerParking = [roadside("entry", "west", 0.5, -PARKING_OFFSET), roadside("east", "entry", 0.5, -PARKING_OFFSET)];
const parking = [...innerParking, ...WIDE_PARKING];

const landmarks = [
  { kind: "cave", x: -15, z: 19.8, r: 3.5, face: 0.5 },
  { kind: "windmill", x: -6.5, z: -22.6, r: 2, face: 0.15 },
  { kind: "shed", x: 14, z: -9.6, r: 2, face: -0.9 },
  { kind: "cart", x: -13.8, z: 6.3, r: 1.4, face: 0.6, id: "cart", breaks: "bush" },
  { kind: "desk", x: 3.3, z: 12.4, r: 0.75, face: -0.25, id: "desk", breaks: "bush" },
  { kind: "signboard", x: -3.4, z: 12.2, r: 0.8, face: 0.2, id: "signboard", breaks: "bush" },
  { kind: "pile", x: -14.6, z: -9, r: 1.1, face: 0, id: "pile0", breaks: "bush" },
  { kind: "pile", x: 12.6, z: 7.6, r: 0.9, face: 2, id: "pile1", breaks: "bush" },
  { kind: "pile", x: 9.6, z: -13.2, r: 0.8, face: 4, id: "pile2", breaks: "bush" },
  { kind: "pile", x: -3, z: -22.4, r: 1.2, face: 1, id: "pile3", breaks: "bush" },
];
/** 草むしり場の角の旗。 */
export const flags = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: sx * field.halfX, z: sz * field.halfZ })))
  .map((p, i) => ({ ...p, r: 0.15, kind: "flag", id: `flag${i}`, breaks: "small" }));

const hay = [
  roadside("west", "northwest", 0.5, 0.8), roadside("northeast", "east", 0.45, 0.8), roadside("east", "entry", 0.45, 0.8),
];

const missions: Mission[] = [
  {
    title: "草むしり検定", exam: true, start: { x: 0, z: 12 }, seconds: RANKS[0].seconds, reward: 100,
    stages: [{ text: "草をたくさんぬこう", short: "草をぬく", onFoot: true, targets: spots, play: weeding }],
  },
  {
    title: "干し草はこび", start: roadside("entry", "west", 0.25, -0.8), seconds: 90, reward: 190,
    stages: [
      { text: "道ばたの干し草を3たば集めよう", short: "干し草を3たば", kind: "hay", targets: hay },
      { text: "風車小屋へ届けよう", short: "風車小屋へ", carry: true, targets: [roadside("northwest", "north", 0.62, -0.8)] },
    ],
  },
  {
    // 失敗してもやり直しやすいよう、時間制限を置かない。広場は、物を置いていない草むしり場を使う
    title: "怖いやつの討伐", from: "explorer", start: { x: 5.6, z: 12.9 }, reward: 300,
    ask: "さすまたを貸すよ！", thanks: "これで安心だ！",
    stages: [{ text: "怖いやつを、さすまたで追い払おう", short: "つつく", onFoot: true, targets: [{ x: 0, z: 0 }], play: hunting(field, toForest) }],
  },
];

// ちいかわがまとめて抜けるよう、2本ずつ寄せて生やす。組どうしは、まとめ抜きが届かないだけ離す
const patches = [[-7, -4], [0, -5], [7, -4], [-7, 4], [0, 3], [7, 4]]
  .flatMap(([x, z]) => [{ x: x - 0.8, z }, { x: x + 0.8, z: z + 0.6 }]);
const weedingJob = {
  title: "原っぱの草むしり", start: { x: -7, z: 11 }, seconds: 100, reward: 150,
  stages: [{ text: "車を降りて、草を12本ぬこう", short: "草を12本ぬく", kind: "weed", onFoot: true, radius: 0.75, targets: patches }],
};

// 探検家の持ち場。受付の机の隣で、地図を広げている
const residents = [
  { who: "explorer", x: 3.4, z: 13.8, face: 0.65, reach: 2.4, thing: { kind: "mapdesk", x: 4, z: 14.6, face: 0.65, r: 0.55 } },
];

// 旗めぐり。どの順に回ってもよい寄り道なので、時間制限を置かない。旗の場所は world.ts が決める
const quests = [{
  title: "{count}つのエリアの旗めぐり", from: "explorer", start: { x: 5.6, z: 12.9 }, reward: 640,
  text: "各エリアの旗を、好きな順に回ろう", short: "旗を回る", kind: "tourflag",
}];

const clear = [
  ...quests.map(({ start }) => ({ ...start, r: 1.3 })),
  ...innerParking.map((p) => ({ ...p, r: 2 })), ...missionSpots(missions.slice(1)).map((p) => ({ ...p, r: 1.1 })),
  { ...missions[0].start, r: 2 }, ...flags.map(({ x, z }) => ({ x, z, r: 0.3 })), ...residentSpots(residents),
];
// 前からの草木の位置を変えないよう、広げた分の広さ、散歩道、駐車場所は渡さない
const scattered = scatter({ ...network, circuits: circuits.slice(0, innerLoops.length), landmarks }, [
  { kind: "stump", count: 16, r: 0.6 }, { kind: "rock", count: 16, r: 0.6 },
  { kind: "tree", count: 9, r: 0.95, solid: 0.32 }, { kind: "bush", count: 14, r: 0.9 },
], clear).filter((p) => Math.abs(p.x) > field.halfX + p.r || Math.abs(p.z) > field.halfZ + p.r);

// 草木の並びを変えないよう、よける場所を決めたあとに足す
missions.push(weedingJob);

// いちばん外の茂みと通路の茂みは、外へ抜けられないようにするために必ず入れる
const plants = [...hedge(half), ...passageHedge(side, half), ...scattered];

export const fieldArea = {
  id: "field", name: "草むしりの野原", side, entry: "entry", ...network, half,
  // 北の分かれ目から、この先のエリアへ通路が伸びる
  exits: { north: "north" },
  /** よそのエリアから届く荷物の受け取り場所と、よそのエリアへの配達。 */
  doorstep: roadside("east", "entry", 0.5, 0.8),
  errand: { to: "beach", item: "草のかんむり", title: "野原からの贈り物", start: roadside("entry", "west", 0.5, 0.8), seconds: 165, reward: 290 },
  circuits, parking, ponds: [], landmarks, plants, residents, quests, missions,
  // 歩く5人を散歩道5本に1人ずつ。増やすと、持ち場のない姿が一巡して、同じ道を回る2人が同じ姿になる
  villagers: 6, traffic: 3,
  adventures: (places) => {
    // ボス戦は討伐を終えると開くので、討伐が無ければ出さない
    const hunt = places.find(({ id }) => id === "field").missions.find(({ from }) => from === "explorer");
    return hunt ? bossMission(places, hunt.start) : [];
  },
  solids: [
    ...residents.map(({ thing: { x, z, r } }) => ({ x, z, r })),
    // 洞窟は中へ入れるので、全体を1つの円にせず、壁と家具ごとに判定する
    ...landmarks.flatMap((mark) => (mark.kind === "cave" ? caveSolids(mark) : solidsOf([mark]))), ...solidsOf(flags),
    ...penSolids(), ...penThings(), ...MAZE.walls, ...OUTER_SPOTS.map(({ x, z, r }) => ({ x, z, r })),
  ],
  lines: [
    "草むしり、がんばろうね", "金色の草、見た？", "検定に受かりたいなあ",
    "風が気持ちいいね", "この根っこ、しぶとい…！", "終わったら、おにぎり食べよ",
  ],
  mapColor: "#cfdd8c",
  paintMap(c: CanvasRenderingContext2D) {
    c.fillStyle = "#e3dc9a";
    c.fillRect(-field.halfX, -field.halfZ, field.halfX * 2, field.halfZ * 2);
    c.fillRect(PEN.minX, PEN.minZ, PEN.maxX - PEN.minX, PEN.maxZ - PEN.minZ);
    c.fillStyle = "#7fb356";
    for (const { minX, maxX, minZ, maxZ } of MAZE.walls) c.fillRect(minX, minZ, maxX - minX, maxZ - minZ);
  },
};
