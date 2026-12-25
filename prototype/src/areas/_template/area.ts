// 新しいエリアのひな型。フォルダーごと写して使う。
// 座標はエリアの中心を原点にして書く。1辺60mの四角の中に収める。
import { PARKING_OFFSET, createCircuits, createNetwork, outward } from "../../layout.ts";
import { hedge, type Landmark, missionSpots, residentSpots, passageHedge, scatter, solidsOf } from "../../scenery.ts";
import type { Mission } from "../../missions.ts";
import type { Resident } from "../../villagers.ts";

/** 草原から見た方角。 */
const side = "south";
// 通路とつながる分かれ目。草原に近い側の端に置く
const entry = outward(side, -21);

const network = createNetwork({
  entry: [entry.x, entry.z], left: [-20, 0], bottom: [0, 20], right: [20, 0],
}, [["entry", "left", 1.5], ["left", "bottom", 1.5], ["bottom", "right", 1.5], ["right", "entry", 1.5]]);
const { roadside } = network;

const circuits = createCircuits([{ x: 0, z: 6, rx: 6, rz: 4 }]);
const parking = [roadside("entry", "right", 0.4, -PARKING_OFFSET)];
// 車で壊れる小物には、エリア内で重ならない id と、breaks（"small" か "bush" か "tree"）を書く。
// 壊れ方は props/prop-break.js が kind ごとに持ち、view.js は breakable に形を渡す
const landmarks: Landmark[] = [{ kind: "house", x: 0, z: -6, r: 1.6, color: "#c3aee6", face: 0 }];

const missions: Mission[] = [
  {
    title: "ためしのおつかい", start: { x: -5, z: -3 }, seconds: 60, reward: 100,
    stages: [{ text: "となりの光まで行こう", short: "光まで行く", targets: [{ x: 6, z: -3 }] }],
  },
];

// 持ち場に立つ住人の例。who は villagers.js の姿の名前で、thing は持ち場に置く物（要らなければ省く）
const residents: Resident[] = [{ who: "plain", x: 6, z: 3, face: 0 }];

// いちばん外の茂みと通路の茂みは、外へ抜けられないようにするために必ず入れる
const plants = [...hedge(), ...passageHedge(side), ...scatter({ ...network, circuits, landmarks }, [
  { kind: "tree", count: 12, r: 0.95, solid: 0.32 }, { kind: "bush", count: 12, r: 1 },
], [...parking.map((p) => ({ ...p, r: 2 })), ...missionSpots(missions).map((p) => ({ ...p, r: 1.3 })), ...residentSpots(residents)])];

export const template = {
  id: "_template", name: "ひな型", side, entry: "entry", ...network,
  // 60m四方でないエリアは half（半分の幅、m）をここに書き、hedge、passageHedge、scatter にも同じ値を渡す
  circuits, parking, ponds: [], landmarks, plants, residents, missions, villagers: 2, traffic: 2,
  // 植物のほかに、ぶつかる物。円 {x, z, r} か 四角 {minX, maxX, minZ, maxZ}
  solids: solidsOf(landmarks),
  lines: ["ここはひな型だよ"],
  mapColor: "#c4dd9b",
};
