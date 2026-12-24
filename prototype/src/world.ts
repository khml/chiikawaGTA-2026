// 描画に依存しない、エリアのつながり。草原を中心に東西南北へ置き、beyond を書いたエリアは、そのエリアの先につなげる。
import { byDistance, SIZES } from "./area-sizes.ts";
import { PLANT_FRAGILITY } from "./destruction.ts";
import { distanceToLine, halfOf, type Line, networkOf, type Node, type Road, type RoadNetwork, type Side, outward, PASSAGE_LENGTH, pitchBetween, SIDES } from "./layout.ts";
import type { Mission, MissionPoint } from "./missions.ts";
import { type Box, type Circle, type Obstacle, type Point, type Rect, square } from "./movement.ts";
import { BRIDGE_TERRAIN, gapToRiver, LANDING_BUSHES, LANDINGS, nearBridge, nearLanding, riverFlows } from "./river.ts";
import { worldHeight } from "./terrain.ts";
import { clearOf, isOpenPath, type Landmark, PASSAGE_HALF, type Plant } from "./scenery.ts";
import type { Resident } from "./villagers.ts";

/** よそのエリアへの配達。to は届け先のエリアの id。 */
interface Errand { to: string; item: string; title: string; start: Point; seconds: number; reward: number; from?: string; cycled?: boolean; short?: string }
/** よそのエリアを回る依頼（withQuests）。 */
interface Quest extends Partial<Omit<Mission, "start">> {
  title: string; start: Point; reward: number; text: string; short: string; visit?: string[]; kind?: string;
  finish?: Mission["stages"][number];
}
/** エリアの定義（areas/<名前>/area.ts）。座標は、エリアの中心が原点。 */
export interface AreaPlan extends RoadNetwork {
  id: string; name: string; half?: number;
  /** つなぎ元から見た方角と、そのつなぎ元の id。side の無いエリアが中心、beyond を省くと中心につながる。 */
  side?: Side; beyond?: string;
  /** 通路とつながる分かれ目。exits は、先につなぐエリアの方角ごとの分かれ目。 */
  entry?: string; exits?: Partial<Record<Side, string>>; passageShift?: number;
  circuits: Line[]; parking: (Point & { heading: number })[]; ponds: Point[]; landmarks: Landmark[]; plants: Plant[]; solids: Obstacle[];
  shop?: Circle; notice?: Circle & { back: number }; doorstep?: MissionPoint;
  residents: Resident[]; missions: Mission[]; errand?: Errand; quests?: Quest[]; adventures?(places: Place[]): Mission[];
  [extra: string]: any;
}
/** 世界に置いたエリア。座標は世界の物で、local に、置く前の定義が残る。 */
export type Place = Placed & { local: Gated };
type Placed = Gated & { center: Point };
/** 出口を開け、当たり判定をまとめたエリア。 */
type Gated = AreaPlan & { half: number; obstacles: Obstacle[] };

// 通路に入ったときには、両端のエリアが動き始めている距離
const WAKE_DISTANCE = PASSAGE_LENGTH + 1;

const shifted = <P extends Point>(list: P[], { x, z }: Point): P[] => list.map((p) => ({ ...p, x: p.x + x, z: p.z + z }));

const boxOf = (o: Obstacle) => ("r" in o ? [o.x - o.r, o.x + o.r, o.z - o.r, o.z + o.r] : [o.minX, o.maxX, o.minZ, o.maxZ]);

const overlaps = (a: Obstacle, b: Obstacle) => {
  const [c, o] = "r" in a ? [a, b] : [b, a];
  // 四角どうしは並べて使わない
  if (!("r" in c)) return false;
  const near = "r" in o ? o : { x: Math.max(o.minX, Math.min(c.x, o.maxX)), z: Math.max(o.minZ, Math.min(c.z, o.maxZ)) };
  return Math.hypot(c.x - near.x, c.z - near.z) < c.r + ("r" in o ? o.r : 0);
};

/**
 * 重なって並ぶ壊れない物（囲いの茂み、海岸線、池など）に同じ group を付ける。
 * エリアごとに手で印を付けると、並べ方を足したときに付け忘れる。
 * 通路の茂みは隣のエリアの茂みと重なるので、世界の座標に移した全エリアをまとめて渡す。
 */
function grouped(obstacles: Obstacle[]): Obstacle[] {
  const solid = obstacles.filter((o) => !(o.fragility ?? PLANT_FRAGILITY[o.kind]));
  const parent = new Map(solid.map((o) => [o, o]));
  const rootOf = (o: Obstacle): Obstacle => (parent.get(o) === o ? o : rootOf(parent.get(o)));
  // どの2つも比べるので何十万回にもなる。ほとんどは離れているので、数だけの比べ方で先に外す
  const [left, right, top, bottom] = [0, 1, 2, 3].map((k) => Float64Array.from(solid, (o) => boxOf(o)[k]));
  for (let i = 0; i < solid.length; i++) {
    for (let k = i + 1; k < solid.length; k++) {
      if (left[i] > right[k] || left[k] > right[i] || top[i] > bottom[k] || top[k] > bottom[i]) continue;
      if (overlaps(solid[i], solid[k])) parent.set(rootOf(solid[i]), rootOf(solid[k]));
    }
  }
  return obstacles.map((o) => (parent.has(o) ? { ...o, group: `group:${rootOf(o).id}` } : o));
}

/** 出口をふさぐ茂みを除き、通路の線を道として加える。 */
function openGates(area: AreaPlan, lines: Point[][]): Gated {
  // 見た目の側が、壊れた当たり判定から植物を引けるように、同じ id を両方へ付ける
  const plants = lines.reduce<Plant[]>(clearOf, area.plants).map((plant, i) => ({ ...plant, id: `${area.id}:p${i}` }));
  // id にはエリアの名前を付けて、ほかのエリアと重ならないようにする。
  // solids に id があれば使う。いくつかの円でできた物は、同じ id にするとまとめて壊れる
  const solids = area.solids.map((o, i) => ({ ...o, id: `${area.id}:${o.id ?? `s${i}`}` }));
  return {
    ...area, half: halfOf(area), ...networkOf(area.nodes, area.roads, lines), plants, solids,
    obstacles: [
      ...plants.map(({ x, z, solid, kind, fence, id }) => ({ x, z, r: solid, kind: fence ? "hedge" : kind, id })),
      ...solids,
    ],
  };
}

/** エリアの中心を原点にした情報を、世界の座標へ移す。 */
function placeArea(area: Gated, center: Point): Placed {
  const move = <P extends Point>(list: P[]) => shifted(list, center);
  const nodes = Object.fromEntries(Object.entries(area.nodes).map(([id, p]) => [id, move([p])[0]]));
  const roads = area.roads.map((road) => ({ ...road, points: move(road.points) }));
  return {
    ...area, center, ...networkOf(nodes, roads, area.passages.map(move)),
    circuits: area.circuits.map((c) => ({ ...c, points: move(c.points) })),
    parking: move(area.parking), ponds: move(area.ponds), landmarks: move(area.landmarks), plants: move(area.plants),
    shop: area.shop && move([area.shop])[0],
    notice: area.notice && move([area.notice])[0],
    obstacles: area.obstacles.map((o) => ("r" in o ? move([o])[0] : {
      ...o, minX: o.minX + center.x, maxX: o.maxX + center.x, minZ: o.minZ + center.z, maxZ: o.maxZ + center.z,
    })),
    missions: area.missions.map((m) => ({
      ...m, start: move([m.start])[0], stages: m.stages.map((s) => ({ ...s, targets: move(s.targets) })),
    })),
  };
}

/** よそのエリアへの配達。届け先のエリアが無い世界では、中心のエリアへ届ける。 */
function withErrand(place: Place, places: Place[]): Place {
  const { errand } = place;
  if (!errand) return place;
  const goal = places.find(({ id }) => id === errand.to) ?? places[0];
  const { title, seconds, reward, item, from, cycled, short } = errand;
  return {
    ...place,
    missions: [...place.missions, {
      title, seconds: byDistance(seconds, [place.id, goal.id]), reward, from, cycled, start: shifted([errand.start], place.center)[0],
      stages: [{ text: `${item}を${goal.name}へ届けよう`, short: short ?? `${goal.name}へ`, carry: true, targets: shifted([goal.doorstep], goal.center) }],
    }],
  };
}

/**
 * よそのエリアを回る住人の依頼。visit は回る先のエリア（省くと全部）で、今ある分だけを回る。
 * 1つも無ければ中心のエリアを回り、世界を組み替えても依頼が成り立つようにする。
 * title と text の {places} は回る先の名前、{count} はその数になる。
 */
function withQuests(place: Place, places: Place[]): Place {
  const { quests = [] } = place;
  const missions = quests.map(({ start, visit, title, text, short, kind, finish, ...quest }) => {
    // 先につないだエリアは、回る先を省いた依頼には足さない。エリアを足すたびに、前からある依頼が長くなる
    const goals = visit ? places.filter(({ id }) => visit.includes(id)) : places.filter(({ doorstep, beyond }) => doorstep && !beyond);
    const visited = goals.length ? goals : [places[0]];
    const targets = visited.flatMap((goal) => shifted([goal.doorstep], goal.center));
    const fill = (words: string) => words.replace("{places}", visited.map(({ name }) => name).join("と")).replace("{count}", String(visited.length));
    return {
      ...quest, title: fill(title), seconds: byDistance(quest.seconds, [place.id, ...visited.map(({ id }) => id), place.id]), start: shifted([start], place.center)[0],
      stages: [{ text: fill(text), short, kind, targets },
        ...(finish ? [{ ...finish, targets: shifted(finish.targets, place.center) }] : [])],
    };
  });
  return { ...place, missions: [...place.missions, ...missions] };
}

/** いくつものエリアを使う依頼。エリアの area.ts が adventures(places) で、世界の座標で返す。 */
const withAdventures = (place: Place, places: Place[]): Place => (place.adventures
  ? { ...place, missions: [...place.missions, ...place.adventures(places)] } : place);

const gapToSquare = (p: Point, { center: { x, z }, half }: Pick<Place, "center" | "half">) =>
  Math.hypot(Math.max(0, Math.abs(p.x - x) - half), Math.max(0, Math.abs(p.z - z) - half));

/**
 * 中心のほかに入れるエリア。つなぎ元を外したエリアは中心へつなぎ直すが、
 * 同じ方角をほかのエリアが使っていると重なるので、入れない。
 */
function connectable(areas: AreaPlan[]) {
  const ids = new Set(areas.map(({ id }) => id));
  const orphan = ({ beyond }: AreaPlan) => Boolean(beyond) && !ids.has(beyond);
  const taken = new Set(areas.filter(({ side, beyond }) => side && !beyond).map(({ side }) => side));
  return areas.filter((area) => {
    if (!area.side || !orphan(area)) return Boolean(area.side);
    if (taken.has(area.side)) return false;
    taken.add(area.side);
    return true;
  });
}

/**
 * areas のうち side のないものが中心になる。local は描画用で、エリアの中心が原点。
 * side は、つなぎ元（beyond に書いた id のエリア。省くと中心）から見た方角。
 */
export function createWorld(areas: AreaPlan[]) {
  const hub = areas.find((area) => !area.side);
  const branches = connectable(areas);
  // 川は、表の広さ（area-sizes.ts）に合わせて引いてある。広さが違う町では、エリアの中を横切る
  const river = riverFlows(areas) && areas.every((area) => halfOf(area) === (SIZES[area.id] ?? halfOf(area)));
  // つなぎ元を外した世界では、中心へつなぎ直す
  const parentOf = (area: AreaPlan) => branches.find(({ id }) => id === area.beyond) ?? hub;
  const centerOf = (area: AreaPlan): Point => {
    if (!area.side) return { x: 0, z: 0 };
    const parent = parentOf(area);
    const from = centerOf(parent);
    const pitch = pitchBetween(parent, area);
    return { x: from.x + SIDES[area.side].x * pitch, z: from.z + SIDES[area.side].z * pitch };
  };

  /** 通路の線。世界の座標で返す。 */
  const lineOf = (area: AreaPlan) => {
    const parent = parentOf(area);
    const exit = parent.nodes[parent.exits?.[area.side] ?? SIDES[area.side].gate];
    const [from, to] = [shifted([exit], centerOf(parent))[0], shifted([area.nodes[area.entry]], centerOf(area))[0]];
    return Array.from({ length: 21 }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / 20, z: from.z + ((to.z - from.z) * i) / 20 }));
  };
  const places = [hub, ...branches].map((area) => {
    const center = centerOf(area);
    // 自分へ入る通路を先頭に置く。道は、その1本だけを敷く（props/ground.js）
    const lines = [...(area.side ? [area] : []), ...branches.filter((child) => parentOf(child) === area)]
      .map((child) => shifted(lineOf(child), { x: -center.x, z: -center.z }));
    if (!river) return { local: openGates(area, lines), center };
    const onMap = ({ x, z }: Point) => ({ x: x + center.x, z: z + center.z });
    const half = halfOf(area);
    const plants = area.plants.filter((plant) => !nearBridge(onMap(plant)) && !nearLanding(onMap(plant))).concat(
      LANDING_BUSHES.map((bush) => ({ ...bush, x: bush.x - center.x, z: bush.z - center.z })).filter(({ x, z }) => Math.max(Math.abs(x), Math.abs(z)) < half));
    // 囲いの外の森が、川の中に生えないようにする
    return { local: { ...openGates({ ...area, plants }, lines), toRiver: (p: Point) => gapToRiver(onMap(p)) }, center };
  }).map(({ local, center }) => ({ ...placeArea(local, center), local })).map((place, i, all) => withAdventures(place, all))
    .map((place, i, all) => withQuests(place, all))
    // 配達はエリアの依頼の最後に置く約束なので、住人の依頼より後に足す
    .map((place, i, all) => withErrand(place, all));

  const solid = grouped(places.flatMap((place) => place.obstacles));
  for (const place of places) place.obstacles = solid.splice(0, place.obstacles.length);

  // 四角どうしを重ねないと、体の半径の分だけ狭めたときに継ぎ目で止まる
  const passages = branches.map((area) => {
    const { side } = area;
    const parent = parentOf(area);
    const { passageShift: shift = 0 } = area;
    const [a, b] = shifted([outward(side, halfOf(parent) - 3, shift - PASSAGE_HALF), outward(side, pitchBetween(parent, area) - halfOf(area) + 3, shift + PASSAGE_HALF)], centerOf(parent));
    return { minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z) };
  });

  const bounds = [...places.map(({ center, half }) => square(half, center)), ...passages];
  const onLand = ({ from }: { from: Point }) => bounds.some((b) => from.x >= b.minX && from.x <= b.maxX && from.z >= b.minZ && from.z <= b.maxZ);
  const areaAt = (p: Point) => places.find((place) => gapToSquare(p, place) === 0);
  return {
    areas: places,
    /** 場所ごとの地面の高さ。高さのあるエリアが無ければ null（terrain.ts）。 */
    heightAt: worldHeight(river ? [...places, BRIDGE_TERRAIN] : places),
    /** 山のふもとから海までの川があるか（river.ts）。 */
    river,
    /** 陸から歩いて行ける船着き場。 */
    landings: river ? LANDINGS.filter(onLand) : [],
    bounds,
    areaAt,
    /** p の近くにあり、動かして細かく描くエリア。 */
    near: (p: Point) => places.filter((place) => gapToSquare(p, place) < WAKE_DISTANCE),
    /** 気ままに歩く仲間が、まっすぐ行けるか。通路に取り残されたら、どちらかのエリアへ向かう。 */
    canWalk(from: Point, to: Point, obstacles: Obstacle[]) {
      const area = areaAt(to);
      if (areaAt(from)) return areaAt(from) === area && isOpenPath(area, from, to, obstacles, area.center);
      return Boolean(area) || places.some(({ passages }) => passages.some((line) => distanceToLine(to, line) < 1.2));
    },
  };
}

export type World = ReturnType<typeof createWorld>;
