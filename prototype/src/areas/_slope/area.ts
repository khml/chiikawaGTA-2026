// 試しの坂。遊ぶ人には出さず、アドレスに #slope を付けたときだけ開く（main.js）。
// areas/index.js には足さない。足すと町に入り、エリアの共通の決まりの対象になる。
import { PARKING_OFFSET, createCircuits, createNetwork, outward } from "../../layout.ts";
import { hedge, missionSpots, passageHedge, scatter } from "../../scenery.ts";
import type { Mission } from "../../missions.ts";
import { heightAt, HOLLOW, KNOLL } from "./hills.ts";

const side = "north";
const entry = outward(side, -21);

const network = createNetwork({
  entry: [entry.x, entry.z], left: [-20, 0], top: [0, -20], right: [20, 0],
}, [["entry", "left", 1.5], ["left", "top", 1.5], ["top", "right", 1.5], ["right", "entry", 1.5]]);
const { roadside } = network;

const circuits = createCircuits([{ x: 0, z: 9, rx: 7, rz: 4 }]);
const parking = [roadside("entry", "right", 0.3, -PARKING_OFFSET), roadside("entry", "left", 0.3, PARKING_OFFSET)];

const missions: Mission[] = [
  {
    title: "坂の上まで", start: { x: -3, z: 16 }, seconds: 90, reward: 100,
    stages: [{ text: "坂の上の光まで行こう", short: "坂の上へ", targets: [{ x: 0, z: -16 }] }],
  },
];

const plants = [...hedge(), ...passageHedge(side), ...scatter({ ...network, circuits, landmarks: [] }, [
  { kind: "tree", count: 14, r: 0.95, solid: 0.32 }, { kind: "bush", count: 10, r: 1 },
], [
  ...parking.map((p) => ({ ...p, r: 2 })), ...missionSpots(missions).map((p) => ({ ...p, r: 1.3 })),
  // 坂の性質を確かめる所には、何も置かない
  { x: 0, z: -2, r: 7 }, { x: HOLLOW.x, z: HOLLOW.z, r: HOLLOW.far }, { x: KNOLL.x, z: KNOLL.z, r: KNOLL.r },
])];

export const slope = {
  id: "_slope", name: "試しの坂", side, entry: "entry", ...network,
  heightAt,
  circuits, parking, ponds: [], landmarks: [], plants, residents: [], missions, villagers: 2, traffic: 2,
  solids: [],
  lines: ["坂はゆっくりね"],
  mapColor: "#c4dd9b",
};
