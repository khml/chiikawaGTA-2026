// 山。野原の北の通路から入る。ふもとの村から、道がぐるりと頂上の広場を通って村へ戻る。
import { PARKING_OFFSET, createCircuits, createNetwork, outward } from "../../layout.ts";
import { hedge, type Landmark, missionSpots, passageHedge, residentSpots, scatter, solidsOf } from "../../scenery.ts";
import type { Mission } from "../../missions.ts";
import type { Point } from "../../movement.ts";
import type { Resident } from "../../villagers.ts";
import { heightAt, PEAK, PLAZA_RADIUS } from "./hills.ts";
import { RESERVED } from "./reserved.ts";
import { SLED_MISSIONS } from "./sled.ts";

const side = "north";
const half = 45;
const entry = outward(side, -36);

const network = createNetwork({
  entry: [entry.x, entry.z], east: [25, 26], eastBend: [31, 0], eastShoulder: [20, -22],
  top: [0, -20], westShoulder: [-20, -22], westBend: [-31, 0], west: [-25, 26],
}, [
  ["entry", "east", 2], ["east", "eastBend", -2.5], ["eastBend", "eastShoulder", 3], ["eastShoulder", "top", -2.5],
  ["top", "westShoulder", -2.5], ["westShoulder", "westBend", 3], ["westBend", "west", -2.5], ["west", "entry", 2],
]);
const { roadside } = network;

export const flowerField = { x: -20, z: 13, r: 5.5 };

const circuits = createCircuits([{ x: 0, z: 28.3, rx: 5, rz: 1.2 }, { x: -0.5, z: -9, rx: 3.5, rz: 2 }]);
const parking = [roadside("entry", "east", 0.45, -PARKING_OFFSET), roadside("west", "entry", 0.55, -PARKING_OFFSET)];

const house = (x: number, z: number, face: number, color: string): Landmark => ({ kind: "house", x, z, face, color, r: 1.6 });
const landmarks: Landmark[] = [
  house(-10, 25, 0.3, "#f3a6b4"), house(10, 25, -0.3, "#8fc3e6"),
  house(-13, 39, 2.6, "#f5cd6b"), house(13, 39, -2.6, "#c3aee6"),
  { kind: "cairn", x: 1, z: -15.5, r: 1.1, face: 0 },
  { kind: "bell", x: 7, z: -9, r: 0.9, face: -0.9 },
  { kind: "scope", x: 2.5, z: -5.5, r: 0.35, face: 0 },
  { kind: "guidepost", x: 8, z: 27.5, r: 0.3, face: 0 },
  ...[[-7, 22], [7, 22], [-10, -11], [10, -12]].map(([x, z]) => ({ kind: "lantern", x, z, r: 0.2, face: 0 })),
];

const spot = (x: number, z: number): Point => ({ x, z });
const linen = [spot(-24, -2), spot(24, -4), spot(12, -30)];
const chimes = [spot(-7, -3), spot(8, -4), spot(-9, -17)];
const cones = [spot(24, 8), spot(25, -16), spot(10, -31), spot(-12, -30), spot(-25, -13)];
const petals = [[-23, 11], [-18, 10], [-16, 14], [-21, 15], [-23, 16], [-19, 13]].map(([x, z]) => spot(x, z));
const patrol = [
  roadside("east", "eastBend", 0.5, 0.8), roadside("eastBend", "eastShoulder", 0.6, 0.8), roadside("eastShoulder", "top", 0.6, 0.8),
  roadside("top", "westShoulder", 0.6, 0.8), roadside("westShoulder", "westBend", 0.5, 0.8), roadside("westBend", "west", 0.5, 0.8),
];

const missions: Mission[] = [
  {
    title: "朝市の荷上げ", start: spot(-5, 31), seconds: 120, reward: 150,
    stages: [
      { text: "村の道ばたで、お弁当を2つ積もう", short: "お弁当を2つ", kind: "bento", targets: [roadside("west", "entry", 0.3, 0.8), roadside("entry", "east", 0.7, 0.8)] },
      { text: "頂上の広場へお弁当を届けよう", short: "頂上へ", carry: true, targets: [spot(-0.5, -13)] },
    ],
  },
  {
    title: "峠道の見回り", start: roadside("entry", "east", 0.2, 0.8), seconds: 180, reward: 180,
    stages: [{ text: "車で山道をひと回りして、旗を立て直そう", short: "旗を立て直す", kind: "pennant", targets: patrol }],
  },
  {
    title: "まつぼっくり拾い", start: spot(16, 17), reward: 320,
    stages: [{ text: "山の林で、まつぼっくりを5つ拾おう", short: "松ぼっくり5つ", kind: "pinecone", onFoot: true, targets: cones }],
  },
  {
    title: "花びら集め", start: spot(-13, 17), seconds: 100, reward: 70,
    stages: [{ text: "花畑で、落ちた花びらを集めよう", short: "花びらを集める", kind: "petal", onFoot: true, targets: petals }],
  },
  {
    title: "飛んだまくらカバー", from: "innkeeper", start: spot(-4, 25.9), reward: 320,
    ask: "干した物が、山の上まで飛んじゃった…", thanks: "今夜もぐっすり眠れるよ！",
    stages: [{ text: "山に飛んだまくらカバーを集めよう", short: "カバーを3枚", kind: "linen", onFoot: true, targets: linen }],
  },
  {
    title: "山の風鈴", from: "bellkeeper", start: spot(6, -5.1), reward: 260,
    ask: "風で落ちた風鈴を、拾ってきてくれる？", thanks: "また、いい音がするね！",
    stages: [{ text: "頂上の広場のまわりで、風鈴を拾おう", short: "風鈴を3つ", kind: "chime", onFoot: true, targets: chimes }],
  },
];

const residents: Resident[] = [
  { who: "innkeeper", x: -4, z: 24.5, face: 0.2, reach: 1.7 },
  { who: "bellkeeper", x: 6, z: -6.5, face: -0.4, reach: 1.7 },
];

// 回る先は world.ts が、今ある分のエリアに合わせて決める
const quests = [{
  title: "鐘守りの山だより", from: "bellkeeper", start: spot(6, -5.1), reward: 480, kind: "letter", visit: ["meadow", "field"],
  ask: "下の町へ、山の便りを届けてくれる？", thanks: "返事の鐘を鳴らしておくね！",
  text: "山の便りを、{places}へ届けよう", short: "便りを届ける",
  finish: { text: "頂上の鐘守りに知らせよう", short: "鐘守りへ", targets: [spot(6, -5.1)] },
}];

/** 依頼の目印と、空けてある場所。草木を置かない。 */
const along = (points: Point[]) => points.slice(1).flatMap((b, i) => {
  const a = points[i];
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2);
  return Array.from({ length: steps + 1 }, (_, k) => ({
    x: a.x + ((b.x - a.x) * k) / steps, z: a.z + ((b.z - a.z) * k) / steps, r: RESERVED.sledCourses.halfWidth,
  }));
});
const { sledCourses, sledJumps, lostSpots, insectWoods, ...places } = RESERVED;
const clear = [
  ...Object.values(places), ...sledJumps, ...lostSpots, ...along(sledCourses.easy), ...along(sledCourses.fast),
  { x: PEAK.x, z: PEAK.z, r: PLAZA_RADIUS + 2 }, flowerField,
  { x: 0, z: 31, r: 13 }, { x: -13, z: 39, r: 4 }, { x: 13, z: 39, r: 4 },
  // ふもとの南の斜面は開けておき、頂上から町が見えるようにする
  { x: 0, z: 10, r: 9 },
  ...parking.map((p) => ({ ...p, r: 2 })),
  ...missionSpots(missions).map((p) => ({ ...p, r: 1.3 })), ...[...linen, ...chimes].map((p) => ({ ...p, r: 1.3 })),
  ...residentSpots(residents),
];

// いちばん外の茂みと通路の茂みは、外へ抜けられないようにするために必ず入れる
const plants = [...hedge(half), ...passageHedge(side, half), ...scatter({ ...network, half, circuits, landmarks }, [
  { kind: "pine", count: 70, r: 0.95, solid: 0.35 }, { kind: "rock", count: 12, r: 0.55 }, { kind: "bush", count: 8, r: 0.8 },
], clear)];

export const mountain = {
  id: "mountain", name: "ぽこぽこ山", side, beyond: "field", entry: "entry", ...network, half, heightAt,
  doorstep: roadside("west", "entry", 0.75, 0.8),
  errand: { to: "meadow", item: "山のわき水", title: "わき水のおすそわけ", start: roadside("entry", "east", 0.3, 0.8), seconds: 150, reward: 200 },
  circuits, parking, ponds: [], landmarks, plants, residents, quests, missions: [...missions, ...SLED_MISSIONS], villagers: 6, traffic: 2,
  solids: solidsOf(landmarks),
  reserved: RESERVED,
  lines: [
    "てっぺんから、町が見えるんだよ", "坂道は、ゆっくりがいちばん", "冬は上から白くなるの",
    "鐘の音、下まで届くかな", "まつぼっくり、いい形", "お弁当は、上で食べる派",
  ],
  mapColor: "#b5d391",
  paintMap(c: CanvasRenderingContext2D) {
    for (const [r, color] of [[31, "#a9c983"], [20, "#9cbd78"], [PLAZA_RADIUS, "#e8ddb8"]] as const) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(PEAK.x, PEAK.z, r, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = "#f4c3cf";
    c.beginPath();
    c.arc(flowerField.x, flowerField.z, flowerField.r, 0, Math.PI * 2);
    c.fill();
    for (const { kind, x, z, r, color } of landmarks) {
      if (kind !== "house") continue;
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, z, r, 0, Math.PI * 2);
      c.fill();
    }
  },
};
