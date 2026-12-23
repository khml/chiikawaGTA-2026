// 虫が出る場所、逃げ方、網が届く距離の決まり。描画は扱わない。
import { availableAt, pickCreature } from "./creatures.ts";
import { distanceToLine, ROAD_WIDTH } from "./layout.js";
import type { Circle, Obstacle, Point } from "./movement.ts";

interface Plant extends Point { kind: string; fence?: boolean; turn: number; solid: number }
interface BugArea {
  id: string; plants: Plant[]; obstacles: Obstacle[]; circuits: { points: Point[] }[];
  distanceToRoad(p: Point): number;
  /** 図鑑の場所の名前。省くと id。 */
  bugPlace?: string;
  /** 虫の出る所を絞る円。座標は center が原点。 */
  center?: Point; bugWoods?: Circle;
}
/** fled は逃げ始めてからの秒数で、止まっていれば null。 */
export interface Bug extends Point { id: string; fled: number | null; heading: number }
interface Now {
  area: BugArea; night: number; player: Point; running: boolean; movers: Circle[]; found: Set<string>;
}

/** エリアごとに同時に出る数。大きな森は、描く量に余裕がない。 */
export const BUG_LIMIT: Record<string, number> = { meadow: 2, field: 2, forest: 1, mountain: 2, village: 2 };
export const NET_REACH = 1.25;
export const SCARE_DISTANCE = 2.8;
export const FLEE_SECONDS = 1.4;
const FLEE_SPEED = 3;
const RESPAWN_SECONDS = 6;
// 目の前に急に現れず、歩いて行ける遠さ
const APPEAR = [4, 14];
const FORGET = 22;
const PLANT_KINDS = new Set(["tree", "bush", "wood", "stump", "pine"]);
const BESIDE = 0.35;

const away = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const inside = (p: Point, o: Obstacle, margin: number) => ("r" in o ? away(p, o) < o.r + margin
  : p.x > o.minX - margin && p.x < o.maxX + margin && p.z > o.minZ - margin && p.z < o.maxZ + margin);

/** そのエリアで虫がとまれる、草木のそば。車道と住人の散歩道は避ける。 */
export function bugSpots(area: BugArea): Point[] {
  const { bugWoods, center } = area;
  const inWoods = (p: Point) => !bugWoods || away(p, { x: center.x + bugWoods.x, z: center.z + bugWoods.z }) < bugWoods.r;
  return area.plants.filter((plant) => !plant.fence && PLANT_KINDS.has(plant.kind) && inWoods(plant)).flatMap((plant) => {
    // 草木の周りを8方向に調べ、最初に空いている所を使う。向きの順は草木ごとにずらす
    const spots = Array.from({ length: 8 }, (_, i) => {
      const angle = plant.turn + (i * Math.PI) / 4;
      const out = plant.solid + BESIDE;
      return { x: plant.x + Math.sin(angle) * out, z: plant.z + Math.cos(angle) * out };
    });
    const spot = spots.find((p) => area.distanceToRoad(p) > ROAD_WIDTH / 2 + 0.8
      && area.circuits.every(({ points }) => distanceToLine(p, points) > 1.2)
      && !area.obstacles.some((o) => inside(p, o, 0.1)));
    return spot ? [spot] : [];
  });
}

/** 町に出ている虫。 */
export class Bugs {
  random: () => number;
  bugs: Bug[] = [];
  /** 次に出るまでの秒数。 */
  wait = 0;
  area: BugArea | null = null;
  spots: Point[] = [];

  constructor(random = Math.random) {
    this.random = random;
  }

  clear() {
    this.bugs.length = 0;
    this.area = null;
    this.wait = 0;
  }

  /**
   * running は操作中のキャラが走っているか。仲間や車は渡さないので、虫は驚かない。
   * movers は町の車と住人の円。逃げ始めた虫がいれば "fled" を返す。
   */
  update(dt: number, { area, night, player, running, movers, found }: Now): "fled" | null {
    if (area !== this.area) {
      this.clear();
      this.area = area;
      this.spots = BUG_LIMIT[area.id] ? bugSpots(area) : [];
    }
    let event: "fled" | null = null;
    for (const bug of this.bugs) {
      if (bug.fled !== null) {
        bug.fled += dt;
        bug.x += Math.sin(bug.heading) * FLEE_SPEED * dt;
        bug.z += Math.cos(bug.heading) * FLEE_SPEED * dt;
      } else if (running && away(bug, player) < SCARE_DISTANCE) {
        bug.fled = 0;
        bug.heading = Math.atan2(bug.x - player.x, bug.z - player.z);
        event = "fled";
      }
    }
    const awake = new Set(availableAt(area.bugPlace ?? area.id, night).map(({ id }) => id));
    const gone = (bug: Bug) => (bug.fled !== null ? bug.fled >= FLEE_SECONDS : away(bug, player) > FORGET || !awake.has(bug.id));
    for (const bug of this.bugs.filter(gone)) this.remove(bug, bug.fled === null ? 0 : RESPAWN_SECONDS);

    this.wait -= dt;
    if (this.wait <= 0 && this.bugs.length < (BUG_LIMIT[area.id] ?? 0)) this.appear(night, player, movers, found);
    return event;
  }

  appear(night: number, player: Point, movers: Circle[], found: Set<string>) {
    const free = this.spots.filter((p) => {
      const far = away(p, player);
      return far >= APPEAR[0] && far <= APPEAR[1]
        && !this.bugs.some((bug) => away(bug, p) < SCARE_DISTANCE * 2) && !movers.some((o) => inside(p, o, 1.5));
    });
    if (!free.length) return;
    const spot = free[Math.floor(this.random() * free.length)];
    const creature = pickCreature(this.area.bugPlace ?? this.area.id, night, found, this.random);
    if (creature) this.bugs.push({ id: creature.id, x: spot.x, z: spot.z, fled: null, heading: 0 });
  }

  remove(bug: Bug, wait = RESPAWN_SECONDS) {
    this.bugs.splice(this.bugs.indexOf(bug), 1);
    this.wait = Math.max(this.wait, wait);
  }

  /** 網が届く虫のうち、いちばん近いもの。 */
  inReach(player: Point) {
    return this.bugs.filter((bug) => bug.fled === null && away(bug, player) <= NET_REACH)
      .sort((a, b) => away(a, player) - away(b, player))[0] ?? null;
  }
}
