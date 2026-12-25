// 山の番人と花育て、その依頼、山の池と虫の林。
// area.ts の missions と residents に直接足すと、草木をまく場所の計算が変わって林の並びが動くので、できた定義に後から重ねる。
// そのため、ここで置く場所が草木に埋もれないことは、計算のテストで見る。
import type { Mission } from "../../missions.ts";
import type { Obstacle, Point } from "../../movement.ts";
import type { Resident } from "../../villagers.ts";
import { RESERVED } from "./reserved.ts";

const spot = (x: number, z: number): Point => ({ x, z });
const { keeper, grower, pond, insectWoods, lostSpots } = RESERVED;

export const residents: Resident[] = [
  { who: "hutkeeper", x: keeper.x, z: keeper.z, face: 1.1, reach: 1.7 },
  { who: "grower", x: grower.x, z: grower.z, face: 0.9, reach: 1.7 },
];

const KEEPER_START = spot(-4.6, -14.3);
const GROWER_START = spot(-15.7, 18.2);

export const missions: Mission[] = [
  {
    title: "頂上への荷物運び", from: "hutkeeper", start: KEEPER_START, reward: 300,
    ask: "ふもとに届いたまきを、運んでくれる？", thanks: "これで今夜もあったかいよ！",
    stages: [
      { text: "ふもとの村で、まきの束を2つ受け取ろう", short: "まきを2束", kind: "firewood", onFoot: true, targets: [spot(-4.5, 32.5), spot(4.5, 32.5)] },
      { text: "まきを頂上の山小屋へ運ぼう", short: "山小屋へ", onFoot: true, carry: true, targets: [spot(-3, -15.5)] },
    ],
  },
  {
    title: "迷子の羊さがし", from: "hutkeeper", start: KEEPER_START, reward: 380,
    ask: "羊が3匹、散歩から戻らないんだ", thanks: "みんな、おかえり！",
    stages: [
      { text: "山のすみで、のんびりしている羊を3匹さがそう", short: "羊を3匹", kind: "sheep", onFoot: true, targets: [lostSpots[0], lostSpots[2], lostSpots[3]] },
      { text: "山小屋の番人に知らせよう", short: "番人へ", targets: [KEEPER_START] },
    ],
  },
  {
    title: "花の種まき", from: "grower", start: GROWER_START, reward: 120,
    ask: "花畑に、次の花の種をまいてほしいな", thanks: "芽が出たら、見に来てね！",
    stages: [{
      text: "花畑の4か所に、種をまこう", short: "種を4か所", kind: "seed", onFoot: true,
      targets: [spot(-16, 13), spot(-20, 9), spot(-24, 13), spot(-20, 17)],
    }],
  },
  {
    title: "夜の星さがし", from: "grower", start: GROWER_START, reward: 400, nightOnly: true,
    ask: "星のきれいな所を、見てきてくれる？", thanks: "いい夜だね。教えてくれてありがとう！",
    stages: [
      { text: "空の開けた3か所で、星をさがそう", short: "星を3か所", kind: "star", onFoot: true, targets: [spot(13, -27), spot(-17, -24), spot(22, -10)] },
      { text: "花育てに、見えた星を教えよう", short: "花育てへ", targets: [GROWER_START] },
    ],
  },
];

// 水の上を歩けないように、楕円を円で埋める
const POND = { x: pond.x, z: pond.z, rx: 3.6, rz: 3, place: "tarn" };
const water = [-1.1, 0, 1.1].flatMap((dx) => [-0.6, 0.6].map((dz) => ({ x: pond.x + dx, z: pond.z + dz, r: 2.4 })));
// 虫は林の中だけに出す。頂上の広場まで届く広さにすると、眺めの重い所で描く物が増える
const WOODS = { x: insectWoods.x, z: insectWoods.z, r: 15 };

/** 定義のうち、ここで足す欄。 */
interface Settled { ponds: Point[]; solids: Obstacle[]; residents: Resident[]; missions: Mission[] }

export const withLife = <A extends Settled>(area: A) => ({
  ...area,
  ponds: [...area.ponds, POND],
  solids: [...area.solids, ...water],
  residents: [...area.residents, ...residents],
  missions: [...area.missions, ...missions],
  bugWoods: WOODS,
});
