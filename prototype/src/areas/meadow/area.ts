// 草原。最初にいるエリアで、ほかのエリアへの入口になる。
import { ARCH_HALF, PARKING_OFFSET, createCircuits, createNetwork, TOWN_HALF } from "../../layout.ts";
import { haul } from "../../haul.ts";
import { across, hedge, type Landmark, missionSpots, type Plant, residentSpots, scatter, solidsOf } from "../../scenery.ts";
import { lingering, NEEDS } from "../../talents.ts";
import type { Mission } from "../../missions.ts";
import type { Resident } from "../../villagers.ts";
import { widen } from "./outskirts.ts";

const network = createNetwork({
  A: [-19, -17], B: [1, -21], C: [20, -17],
  D: [-21, 1], E: [5, 1], F: [21, 1],
  G: [-18, 19], H: [-1, 20], I: [19, 19],
}, [
  ["A", "B", 1.6], ["B", "C", 1.4], ["C", "F", 1.2], ["F", "I", 1.4], ["I", "H", 1.3], ["H", "G", -1.5],
  ["G", "D", 1.4], ["D", "A", 1.3], ["B", "E", 1.5], ["E", "F", 1.1], ["E", "H", -1.3],
]);
const { roadside } = network;

// 道路を渡らない輪にする。住人は車をよけるが、信号のように待ちはしない
const circuits = createCircuits([
  { x: 11, z: 10.5, rx: 4.6, rz: 4.3 },
  { x: -10.7, z: 10.9, rx: 5.6, rz: 4.2 },
  { x: -9, z: -8.6, rx: 5.4, rz: 5 },
  { x: 12, z: -9.6, rx: 3.8, rz: 3.7 },
]);

const parking = [roadside("E", "B", 0.24, PARKING_OFFSET), roadside("H", "E", 0.42, PARKING_OFFSET), roadside("E", "F", 0.36, -PARKING_OFFSET)];
// お店の入口の前。買い物ができる場所
const shop = { x: -6.5, z: 1.4, r: 1.2 };
// 依頼の掲示板を読む場所。お店の横で、板は back だけ奥に立つ
const notice = { x: -3.6, z: 1.4, r: 1.1, back: -1 };
const pond = { x: -10.5, z: 10.9, rx: 4.2, rz: 2.9 };
const log = { x: -3, z: 6.3, heading: -0.4, length: 3.4, r: 0.5 };
const arch = { ...roadside("B", "E", 0.45), half: ARCH_HALF };

const landmarks: Landmark[] = [
  { kind: "pudding", x: -9, z: -8.8, r: 3 },
  { kind: "table", x: -2.6, z: -3.4, r: 0.85, id: "table", breaks: "bush" },
  { kind: "stall", x: 12.6, z: -4.1, r: 1.1 },
  { kind: "taiyaki", x: 7.6, z: -14.4, r: 1.2 },
  { kind: "home", x: -2.5, z: -15.5, r: 2.1, face: 0, room: "home" },
  { kind: "hut", x: shop.x, z: shop.z + 2.3, r: 1.9 },
  // room のある家は、その子の部屋に入れる
  ...([
    [-15.8, -12.6, "#f3a6b4", 0.35, "chiikawa"], [15.8, -14.1, "#8fc3e6", 0.2, "hachiware"], [16.6, 5, "#f5cd6b", 3.0, "usagi"],
    [5.4, 15.6, "#a9c98b", 0.4], [-15.3, -1.9, "#c3aee6", -1.4, "momonga"],
  ] as [x: number, z: number, color: string, face: number, room?: string][]).map(([x, z, color, face, room]) => ({ kind: "house", x, z, r: 1.6, color, face, room })),
];

// 本屋の住人の持ち場の近くに建てる店。scatter の後で足すのは、先に足すと町じゅうの植物の並びが変わるため
const bookshop = { kind: "bookshop", x: -1.75, z: -10.5, r: 1.15, face: -0.4, room: "bookshop" };
// まとめてお届けの受け取り場所と届け先。ほかの依頼の場所を使い、草木の並びを変えない
const haulSpots = [roadside("E", "F", 0.48, 0.8), roadside("A", "B", 0.16, -0.8), roadside("B", "C", 0.8, -0.8)];

const missions: Mission[] = [
  {
    title: "おにぎり配達",
    start: { x: 0.6, z: 3.8 },
    seconds: 60,
    reward: 100,
    stages: [
      { text: "おにぎり屋さんで受け取ろう", short: "おにぎり屋へ", targets: [roadside("E", "F", 0.48, 0.8)] },
      { text: "おなかをすかせた家へ届けよう", short: "家へ届ける", carry: true, targets: [roadside("A", "B", 0.16, -0.8)] },
    ],
  },
  {
    title: "お花のお届け",
    start: roadside("A", "B", 0.5, -0.8),
    seconds: 80,
    reward: 140,
    stages: [
      { text: "3軒にお花を届けよう", short: "3軒へ花を配る", carry: true,
        targets: [roadside("B", "C", 0.8, -0.8), roadside("E", "F", 0.76, -0.8), roadside("H", "I", 0.32, 0.8)] },
    ],
  },
  {
    title: "草むしり",
    start: { x: 11, z: 16 },
    seconds: 60,
    reward: 150,
    stages: [
      { text: "車を降りて、草を8本ぬこう", short: "草を8本ぬく", kind: "weed", onFoot: true, radius: 0.75,
        targets: [[9, 12.6], [11, 13.2], [13, 12.4], [13.6, 10.4], [12.6, 8.4], [10.6, 8], [8.8, 9], [10.8, 10.6]]
          .map(([x, z]) => ({ x, z })) },
    ],
  },
];

// 居場所のある住人。thing は持ち場に置く物。
// reach は、物ごしでも、依頼の光の中からも話せる距離にする
const residents: Resident[] = [
  // 皿と湯のみは食卓の形（props/things.js の table）に含めるので、thing は無い
  { who: "gourmet", x: -1.15, z: -3.38, face: Math.PI / 2, reach: 1.7 },
  { who: "bookseller", x: 0, z: -6.87, face: 1.7, reach: 2.4, thing: { kind: "bookstall", x: 1, z: -7, face: 1.7, r: 0.55 } },
];

/** 切り株の食卓。食いしん坊と話す向きと重ならないよう、反対の側で食べる。 */
const meals = [{ dish: "potluck", who: "gourmet", x: -3.95, z: -3.4, look: { x: -2.6, z: -3.4 } }];

// 住人の前の、依頼を受けて物を返す場所
const atTable = { x: 0.5, z: -3.2 };
const atStall = { x: 0.3, z: -9.2 };
const books = [[9, 4], [10, -2], [3, 12], [-13, 4], [-5, -14], [16, -4]].map(([x, z]) => ({ x, z }));
missions.push({
  title: "迷子の本さがし", from: "bookseller", start: atStall, seconds: 200, reward: 250,
  stages: [
    { text: "まんなか町に落ちた本を6冊、歩いてひろおう", short: "本を6冊ひろう", kind: "book", onFoot: true, radius: 0.9, targets: books },
    { text: "本屋さんへ返そう", short: "本屋へ返す", carry: true, onFoot: true, targets: [atStall] },
  ],
});
/** よそのエリアを回る依頼。回る先は world.ts が、今あるエリアから決める。 */
const quests = [{
  title: "おいしい物の届け物", from: "gourmet", start: atTable, seconds: 300, reward: 480,
  visit: ["beach", "festival"], text: "{places}で食べ物を受け取ろう", short: "食べ物をもらう",
  finish: { text: "車を降りて、食卓へ届けよう", short: "食卓へ届ける", carry: true, onFoot: true, targets: [atTable] },
}];

const doorOf = ({ x, z, r, face }: Landmark) => ({ x: x + Math.sin(face) * (r + 0.6), z: z + Math.cos(face) * (r + 0.6) });
// 扉の正面の木は、枝葉が入れる目印を隠すので植えない
const entrances = [...landmarks.filter(({ kind }) => kind === "house"), bookshop].filter(({ room }) => room).map(doorOf);
const inTheWay = (p: Plant) => Math.hypot(p.x - bookshop.x, p.z - bookshop.z) < p.r + bookshop.r
  || entrances.some((door) => Math.hypot(p.x - door.x, p.z - door.z) < (p.kind === "tree" ? 3.5 : p.solid + 0.8));

const scattered = [...hedge(), ...scatter({ ...network, circuits, landmarks }, [
  { kind: "tree", count: 26, r: 0.95, solid: 0.32 }, { kind: "bush", count: 22, r: 1 },
  { kind: "stump", count: 9, r: 0.45 }, { kind: "rock", count: 10, r: 0.4 },
], [
  { x: -0.5, z: -0.3, r: 3 }, { ...shop, r: 2 }, ...parking.map((p) => ({ ...p, r: 2 })),
  { ...log, r: 2.2 }, { x: pond.x, z: pond.z, r: 4.6 }, { x: arch.x, z: arch.z, r: ARCH_HALF + 0.7 },
  ...missionSpots(missions).map((p) => ({ ...p, r: 1.3 })),
  ...residentSpots(residents), { ...atTable, r: 1.3 },
])];
const plants = scattered.filter((p) => p.fence || !inTheWay(p));

// ハチワレの話し上手を使う依頼。草木の並びを変えないよう、草木を置いたあとに足す
const listeners = [[12.6, -2.2], [8, -11], [-2.5, -12.6], [-7.6, -4]].map(([x, z]) => ({ x, z }));
missions.push({
  title: "お話会のお知らせ", from: "bookseller", start: atStall, seconds: 100, reward: 150,
  ask: "お話会を知らせてくれる？", thanks: "みんな来てくれそう！",
  stages: [{
    text: "印の所でお話会を知らせよう", short: "知らせる", onFoot: true, targets: listeners,
    play: lingering({ need: NEEDS.talk, text: "印の所でお話会を知らせよう", short: "知らせる", done: "聞いてもらえた！" }),
  }],
});
// 本屋さんの最後の番。本を届けたあとに渡すので、unlock は掲示板で先に選べないようにするためだけのもの
missions.push({
  title: "おにぎりを2軒へ", from: "bookseller", start: atStall, seconds: 180, reward: 240,
  unlock: { title: "迷子の本さがし", times: 1 },
  stages: [{ text: "荷物を2つ、2軒に届けよう", short: "荷物を2軒へ", carry: true, targets: haulSpots, play: haul }],
});

// 丸い物は円で、細長い物は円を並べて近似する
const solids = [
  { x: notice.x, z: notice.z + notice.back, r: 0.55 },
  ...residents.filter(({ thing }) => thing).map(({ thing: { x, z, r } }) => ({ x, z, r })),
  ...solidsOf([...landmarks.filter(({ kind }) => kind !== "hut"), bookshop]),
  { minX: shop.x - 1.7, maxX: shop.x + 1.7, minZ: shop.z + 1.3, maxZ: shop.z + 3.3 },
  ...across(4, pond.rx - 2.1).flatMap((dx) => across(2, 0.75).map((dz) => ({ x: pond.x + dx, z: pond.z + dz, r: 2.1 }))),
  ...across(5, log.length / 2 - log.r).map((d) => ({
    x: log.x + Math.sin(log.heading) * d, z: log.z + Math.cos(log.heading) * d, r: log.r,
  })),
  ...[-1, 1].map((side) => ({
    x: arch.x + Math.cos(arch.heading) * arch.half * side, z: arch.z - Math.sin(arch.heading) * arch.half * side, r: 0.22,
  })),
];

/** 草原の真ん中の60m四方。広げた草原でも、この中身はそのまま残る。 */
export const baseMeadow = {
  id: "meadow", name: "まんなか町", ...network, circuits, parking, shop, notice, ponds: [pond], log, arch,
  /** よそのエリアから届く荷物の受け取り場所。 */
  doorstep: roadside("E", "F", 0.76, -0.8),
  landmarks: [...landmarks, bookshop], plants, solids, residents, meals, quests, missions, villagers: 8, traffic: 4,
  lines: [
    "こんにちは！", "おみせは水色のやねだよ", "王冠、かぶってみたいなあ",
    "車に気をつけてね", "おなかすいたね", "黄色い光に入ってみた？",
  ],
  mapColor: "#c4dd9b",
};

export const meadow = widen(baseMeadow, TOWN_HALF);
