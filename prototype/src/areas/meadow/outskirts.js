// 広げた草原の外側。ちょうどよい広さを走って決めるための仮の道と目印で、作り込まない。
import { createNetwork, distanceToLine, HALF_SIZE, networkOf, outward, ROAD_WIDTH, SIDES } from "../../layout.js";
import { clearOf, hedge } from "../../scenery.js";

// 外周の道を、囲いからこれだけ内側に通す。道の外側にも目印を置ける
const RING_INSET = 14;
// いまの草原の置物と草木は、この内側に収まっている。ここより内側には何も足さない
const KEPT = HALF_SIZE - 3;
const SPACING = 9.5;
const HOUSE_COLORS = ["#f3a6b4", "#8fc3e6", "#f5cd6b", "#a9c98b", "#c3aee6"];
// 続けて同じ物が並ばないよう、2種類を混ぜた並び
const KINDS = ["house", "grove", "grove", "house", "grove"];
const REACH = { house: 2.2, grove: 2.6, plaza: 3.6 };
const RING = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];

/** 外周の道と、草原の出口からそこへ伸びる道。出口の先は、となりのエリアへの通路と一直線になる。 */
function ringRoads(area, half) {
  const ring = half - RING_INSET;
  const corner = ring * 0.85;
  const at = (name) => {
    if (SIDES[name]) return outward(name, ring);
    return { x: name.endsWith("east") ? corner : -corner, z: name.startsWith("north") ? -corner : corner };
  };
  const junctions = Object.fromEntries([
    ...RING.map((name) => [name, [at(name).x, at(name).z]]),
    ...Object.values(SIDES).map(({ gate }) => [gate, [area.nodes[gate].x, area.nodes[gate].z]]),
  ]);
  const links = [
    // 時計回りにつなぐと、正のふくらみがすべて外側を向く
    ...RING.map((name, i) => [name, RING[(i + 1) % RING.length], 1.5]),
    ...Object.entries(SIDES).map(([side, { gate }]) => [gate, side, 0]),
  ];
  return createNetwork(junctions, links);
}

/** 道と通路をふさがない所に、仮の目印を並べる。 */
function marks(network, half) {
  const passages = Object.keys(SIDES).map((side) => [outward(side, KEPT - 6), outward(side, half)]);
  const fits = ({ x, z }, r) => Math.max(Math.abs(x), Math.abs(z)) > KEPT + r
    && (x ** 4 + z ** 4) ** 0.25 < half - 4.5 - r
    && network.distanceToRoad({ x, z }) > ROAD_WIDTH / 2 + r + 1
    && passages.every((line) => distanceToLine({ x, z }, line) > ROAD_WIDTH / 2 + r + 2);
  // 広場は大きく、格子に任せると入る所がないので、各辺の道の内側に1つずつ決めて置く
  const plazas = Object.keys(SIDES).map((side) => outward(side, half - RING_INSET - 10, 18));
  const clearOfPlazas = (p, r) => plazas.every((plaza) => Math.hypot(plaza.x - p.x, plaza.z - p.z) > REACH.plaza + r + 1);
  const found = { house: [], grove: [] };
  const steps = Math.floor(half / SPACING);
  let i = 0;
  for (let row = -steps; row <= steps; row++) {
    for (let column = -steps; column <= steps; column++) {
      // 格子のままだと畑の区画のように見えるので、少しずつずらす
      const p = { x: column * SPACING + Math.sin(i * 12.9) * 2.2, z: row * SPACING + Math.cos(i * 7.3) * 2.2 };
      const kind = KINDS[i++ % KINDS.length];
      if (fits(p, REACH[kind]) && clearOfPlazas(p, REACH[kind])) found[kind].push(p);
    }
  }
  return {
    houses: found.house.map((p, k) => ({ ...p, r: REACH.house, color: HOUSE_COLORS[k % HOUSE_COLORS.length], face: (k % 4) * (Math.PI / 2) })),
    groves: found.grove.map((p, k) => ({
      ...p, turn: k * 2.39996,
      trees: [0, 1, 2].map((n) => {
        const angle = k * 2.39996 + (n / 3) * Math.PI * 2;
        return { x: p.x + Math.cos(angle) * 1.7, z: p.z + Math.sin(angle) * 1.7 };
      }),
    })),
    plazas: plazas.map((p) => ({ ...p, r: REACH.plaza })),
  };
}

/** half（半分の幅）まで広げた草原。いまの道、建物、依頼の場所は変えない。60m以下なら、そのまま返す。 */
export function widen(area, half) {
  if (half <= HALF_SIZE) return area;
  const outer = ringRoads(area, half);
  const network = networkOf({ ...outer.nodes, ...area.nodes }, [...area.roads, ...outer.roads]);
  const outskirts = marks(network, half);
  const plants = [
    ...hedge(half),
    ...outer.roads.reduce((kept, { points }) => clearOf(kept, points), area.plants.filter(({ fence }) => !fence)),
  ];
  const solids = [
    ...area.solids,
    ...outskirts.houses.map(({ x, z, r }) => ({ x, z, r })),
    ...outskirts.groves.flatMap(({ trees }) => trees.map(({ x, z }) => ({ x, z, r: 0.35 }))),
    ...outskirts.plazas.map(({ x, z }) => ({ x, z, r: 0.5 })),
  ];
  return {
    ...area, ...network, half, plants, solids, outskirts,
    // 通路は外周の道から始める。真ん中の出口から引くと、そこから外周までの道と二重になる
    exits: Object.fromEntries(Object.keys(SIDES).map((side) => [side, side])),
    // 道が延びた分、町の車を足す
    traffic: area.traffic + Math.round((half - HALF_SIZE) / 15),
    paintMap(c, disc) {
      for (const { x, z, r } of outskirts.plazas) disc(x, z, r, r, "#e8d8ac");
      for (const { x, z, r, color } of outskirts.houses) disc(x, z, r, r, color);
      for (const { x, z } of outskirts.groves) disc(x, z, 2.4, 2.4, "#8dba74");
    },
  };
}
