// 物理エンジン（Rapier）の世界。描画を扱わないので、物の動きを描画なしで確かめられる。
import type { Collider, RigidBody, World } from "@dimforge/rapier3d-compat";
import RAPIER from "@dimforge/rapier3d-compat";
import { type Circle, type Obstacle, type Point, type Rect, resolvePosition } from "./movement.ts";
import { groundAt, type Terrain } from "./terrain.ts";
import { finely, TICK_SECONDS } from "./ticks.ts";

interface Point3 { x: number; y: number; z: number }
type Triple = [number, number, number];
interface Feel { mass: number; friction?: number; bounce?: number; drag?: number }
/** 動く物の形と重さ。half は、箱では3辺の、樽では高さの半分。 */
export type LooseShape = Feel & (
  { shape: "box"; half: Triple } | { shape: "ball"; r: number } | { shape: "barrel"; r: number; half: number });
export interface Ramp extends Point { heading: number; width: number; length: number; height: number }
/** 歩く人。key は、同じ人を見分ける値。 */
export interface Walker extends Point3 { key: unknown; r: number; mass: number }
interface Person extends Point {
  body: RigidBody; collider: Collider; mass: number;
  vx: number; vz: number;
  /** 阻まれ続けた秒数。 */
  stuck: number;
  /** 物をまたいでいる間は、当たらない。 */
  stepping: boolean;
  wanted?: Point;
  /** このコマに歩こうとした長さ。 */
  pace?: number;
}

const GRAVITY = -9.81;
// 跳ねた物が、囲いや建物を飛び越えて取れない所へ入らない高さ
const WALL_HEIGHT = 8;
const GROUND_HALF = 200;
// 坂の面を区切る幅。崖の立ち上がりがなまらない細かさにする
const TERRAIN_CELL = 0.5;
// これより動いたら、歩いたのではなく別の場所へ移したとみなす。間をなぞると、途中の物を全部はね飛ばす
const JUMP_METERS = 1;
// 人が止まった物を押す強さ（N）と、力が出なくなる速さ（m/s）。
// 速さによらず同じ力にすると、一度動いた物は、重くてもすぐ歩く速さまで上がる
const PUSH_FORCE = 260;
const PUSH_SPEED = 4.5;
// 挟まって動かない物に、これだけ阻まれたら、またいで通す。依頼の場所や道が、倒れた物でふさがるのを防ぐ
const STUCK_SECONDS = 0.7;
// 進みたい速さの、この割合も進めないときを、阻まれているとみなす。重い物を押している間は、これより速い
const STUCK_PACE = 0.35;
// 1刻みにこれより動かない人は、立っているとみなす
const STANDING_METERS = 1e-4;

// 押す側どうし、押す側と壁は、町の当たり判定（movement.ts と vehicle.ts）が受け持つので、ここでは当てない
const groups = (member: number, filter: number) => (member << 16) | filter;
const TOWN = 1;
const LOOSE = 2;
const PUSHER = 4;
const CAR = 8;
const FLOOR = 16;
const CHIP = 32;
const FLOOR_GROUPS = groups(FLOOR, LOOSE | CAR | CHIP);
const TOWN_GROUPS = groups(TOWN, LOOSE | CAR | CHIP);
const LOOSE_GROUPS = groups(LOOSE, FLOOR | TOWN | LOOSE | PUSHER | CAR);
// かけらは飾りなので、車や物の動きを変えない
const CHIP_GROUPS = groups(CHIP, FLOOR | TOWN);
const STEPPING_GROUPS = groups(PUSHER, 0);
const PUSHER_GROUPS = groups(PUSHER, LOOSE);
export const CAR_GROUPS = groups(CAR, FLOOR | LOOSE);
export const TUMBLING_GROUPS = groups(CAR, FLOOR | TOWN | LOOSE | CAR);

/** WASM を読む。物理の世界を作る前に、一度だけ待つ。 */
export const loadPhysics = () => RAPIER.init();

const SHAPES = {
  box: ({ half: [x, y, z] }: { half: Triple }) => RAPIER.ColliderDesc.cuboid(x, y, z),
  ball: ({ r }: { r: number }) => RAPIER.ColliderDesc.ball(r),
  barrel: ({ r, half }: { r: number; half: number }) => RAPIER.ColliderDesc.cylinder(half, r),
};

export class Physics {
  world: World;
  bounds: Rect[];
  /** 1刻みの長さ。step の前に、町の刻みにそろえる。 */
  seconds = TICK_SECONDS;
  walls = new Map<Obstacle, Collider>();
  people = new Map<unknown, Person>();
  movers: { body: RigidBody; r: number }[] = [];
  /** 壁にしてある、町の物の並び。同じ並びなら作り直さない。 */
  shown: Obstacle[] | undefined;

  constructor(bounds: Rect[]) {
    this.world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
    // Rapier は刻むたびに、裂けて増えた柔らかい物を探して、すべての物の一覧を見直す。町じゅうの壁の分が重い。
    // ここには柔らかい物がなく、足した物と消した物は、そのときに一覧へ入る。柔らかい物を使うなら、この行を消す
    this.world.mapNewSoftBodies = () => {};
    this.bounds = bounds;
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(GROUND_HALF, 1, GROUND_HALF)
      .setTranslation(0, -1, 0).setFriction(0.8).setCollisionGroups(FLOOR_GROUPS));
  }

  /** 高さのあるエリアの坂と崖。平らな床の上に重ねる。高さは0以上なので、床を切り抜かなくてよい。 */
  addTerrain({ center, half, heightAt }: Terrain) {
    const cells = Math.ceil((half * 2) / TERRAIN_CELL);
    const side = cells + 1;
    // Rapier は、x の列ごとに z の順で並べる
    const heights = new Float32Array(side * side);
    for (let column = 0; column < side; column++) {
      for (let row = 0; row < side; row++) {
        heights[column * side + row] = Math.max(0, heightAt((column / cells - 0.5) * half * 2, (row / cells - 0.5) * half * 2));
      }
    }
    this.world.createCollider(RAPIER.ColliderDesc.heightfield(cells, cells, heights, { x: half * 2, y: 1, z: half * 2 })
      .setTranslation(center.x, 0, center.z).setFriction(0.8).setCollisionGroups(FLOOR_GROUPS));
  }

  /** 車が乗り上げる坂。heading の向きへ上り、奥の端が height の高さになる。 */
  addRamp({ x, z, heading, width, length, height }: Ramp) {
    const [w, sin, cos] = [width / 2, Math.sin(heading), Math.cos(heading)];
    const corners = [[-w, 0, 0], [w, 0, 0], [-w, 0, length], [w, 0, length], [-w, height, length], [w, height, length]];
    // 角ごとに地面の高さに乗せる。上り口の高さでそろえると、下り坂では先端が高い壁になる
    const points = corners.flatMap(([side, y, along]) => {
      const [px, pz] = [x + side * cos + along * sin, z - side * sin + along * cos];
      return [px, groundAt(px, pz) + y, pz];
    });
    this.world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(points)).setFriction(0.8).setCollisionGroups(FLOOR_GROUPS));
  }

  /** 通れない物を、今の町に合わせる。壊れた物は外れ、生え直した物は戻る。 */
  setWalls(obstacles: Obstacle[]) {
    if (obstacles === this.shown) return;
    this.shown = obstacles;
    const gone = new Set(this.walls.keys());
    for (const o of obstacles) {
      if (gone.delete(o) || this.walls.has(o)) continue;
      const half = WALL_HEIGHT / 2;
      const [desc, x, z] = "r" in o ? [RAPIER.ColliderDesc.cylinder(half, o.r), o.x, o.z]
        : [RAPIER.ColliderDesc.cuboid((o.maxX - o.minX) / 2, half, (o.maxZ - o.minZ) / 2), (o.minX + o.maxX) / 2, (o.minZ + o.maxZ) / 2];
      this.walls.set(o, this.world.createCollider(
        desc.setTranslation(x, groundAt(x, z) + half, z).setFriction(0.3).setCollisionGroups(TOWN_GROUPS)));
    }
    for (const o of gone) {
      this.world.removeCollider(this.walls.get(o), true);
      this.walls.delete(o);
    }
  }

  /** 動く物を足す。mass は kg。返す body の位置は、物の中心。 */
  addLoose({ shape, mass, friction = 0.6, bounce = 0.1, drag = 0.1, ...size }: LooseShape, { x, y, z, turn = 0 }: Point3 & { turn?: number }) {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z)
      .setRotation({ x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) })
      .setLinearDamping(drag).setAngularDamping(drag * 3)
      // 走る車に押された小さい物が、1刻みで壁を抜けるのを防ぐ
      .setCcdEnabled(true));
    this.world.createCollider(SHAPES[shape](size as any).setMass(mass).setFriction(friction).setRestitution(bounce)
      .setCollisionGroups(LOOSE_GROUPS), body);
    return body;
  }

  /** body に、重さのない箱を足す。最後の引数は、body の中心からの位置。 */
  addPart(body: RigidBody, half: Triple, { x, y, z }: Point3) {
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(...half).setTranslation(x, y, z).setMass(0)
      .setCollisionGroups(LOOSE_GROUPS), body);
  }

  /** 飛び散ったかけら。half は箱の半分の大きさ、velocity は出るときの速さ。 */
  addChip(half: Triple, { x, y, z }: Point3, velocity: Point3, spin: Point3) {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z)
      .setLinvel(velocity.x, velocity.y, velocity.z).setAngvel(spin).setAngularDamping(0.6));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(...half).setFriction(0.7).setRestitution(0.35)
      .setCollisionGroups(CHIP_GROUPS), body);
    return body;
  }

  remove(body: RigidBody) {
    this.world.removeRigidBody(body);
  }

  /** 押し返されずに物をどかす、車と住人。並びが変わっても、離れた所へ移した扱いになる。 */
  moveMovers(circles: Circle[]) {
    circles.forEach(({ x, z, r }, i) => {
      const at = { x, y: groundAt(x, z) + 0.7, z };
      const known = this.movers[i];
      if (known && known.r === r) {
        const from = known.body.translation();
        if (Math.hypot(from.x - x, from.z - z) > JUMP_METERS) known.body.setTranslation(at, false);
        known.body.setNextKinematicTranslation(at);
        return;
      }
      if (known) this.world.removeRigidBody(known.body);
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y, at.z));
      this.world.createCollider(RAPIER.ColliderDesc.cylinder(0.7, r).setFriction(0.2).setCollisionGroups(PUSHER_GROUPS), body);
      this.movers[i] = { body, r };
    });
    for (const { body } of this.movers.splice(circles.length)) this.world.removeRigidBody(body);
  }

  /**
   * 歩く人を、その体の重さで物に当てる。people は { key, x, y, z, r, mass } の並びで、このコマに歩いた先。
   * step のあとの heldBack で、重い物に止められた分だけ戻った位置が分かる。
   */
  movePeople(people: Walker[]) {
    const gone = new Set(this.people.keys());
    for (const { key, x, y, z, r, mass } of people) {
      gone.delete(key);
      let person = this.people.get(key);
      if (!person) {
        const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y + 0.5, z)
          .lockRotations().setGravityScale(0).enabledTranslations(true, false, true).setCanSleep(false));
        const collider = this.world.createCollider(RAPIER.ColliderDesc.cylinder(0.5, r).setMass(mass).setFriction(0.1)
          .setCollisionGroups(PUSHER_GROUPS), body);
        person = { body, collider, mass, x, z, vx: 0, vz: 0, stuck: 0, stepping: false };
        this.people.set(key, person);
      }
      const [dx, dz] = [x - person.x, z - person.z];
      if (Math.hypot(dx, dz) > JUMP_METERS) Object.assign(person, { x, z, vx: 0, vz: 0 });
      else {
        const wanted = { x: dx / this.seconds, z: dz / this.seconds };
        const change = Math.hypot(wanted.x - person.vx, wanted.z - person.vz);
        const speed = Math.hypot(person.vx, person.vz);
        // 物に触れて速くなろうとする間だけ、足の力の分に限る。ふだんから限ると歩き出しが遅れ、
        // 遅くなるときまで限ると、止まろうとしても滑る
        const labored = Math.hypot(wanted.x, wanted.z) > speed && this.isTouching(person);
        const force = PUSH_FORCE * Math.max(0, 1 - speed / PUSH_SPEED);
        const share = labored ? Math.min(1, (force / person.mass) * this.seconds / (change || 1)) : 1;
        person.vx += (wanted.x - person.vx) * share;
        person.vz += (wanted.z - person.vz) * share;
      }
      person.wanted = { x, z };
      person.pace = Math.hypot(dx, dz);
      person.body.setTranslation({ x: person.x, y: y + 0.5, z: person.z }, true);
      person.body.setLinvel({ x: person.vx, y: 0, z: person.vz }, true);
    }
    for (const key of gone) {
      this.world.removeRigidBody(this.people.get(key).body);
      this.people.delete(key);
    }
  }

  isTouching({ collider }: Person) {
    let touching = false;
    this.world.contactPairsWith(collider, (other) => this.world.contactPair(collider, other, (manifold) => {
      touching ||= manifold.numContacts() > 0;
    }));
    return touching;
  }

  /** 1刻み進める。lead は、分けて進める前に毎回呼ばれ、1回の長さと、始めの1回かどうかを受け取る。 */
  step(lead: (part: number, first: boolean) => void = () => {}) {
    finely(this.seconds, (part, first) => {
      lead(part, first);
      this.world.timestep = part;
      this.world.step();
    });
    for (const person of this.people.values()) {
      // 立っているだけの人まで、転がってきた物に押されて動くと、操作していないのに歩いたように見える
      if (person.pace < STANDING_METERS) {
        Object.assign(person, { ...person.wanted, vx: 0, vz: 0 });
        continue;
      }
      const { x, z } = person.body.translation();
      const v = person.body.linvel();
      this.noticeStuck(person, { x, z });
      Object.assign(person, { x, z, vx: v.x, vz: v.z });
    }
  }

  /** 阻まれ続けた人を、またぎ始めさせる。物から離れたら、また押せるようにする。 */
  noticeStuck(person: Person, { x, z }: Point) {
    const { wanted, pace, collider } = person;
    if (person.stepping) {
      const over = this.world.intersectionWithShape(collider.translation(), collider.rotation(), collider.shape,
        undefined, PUSHER_GROUPS);
      if (!over) this.setStepping(person, false);
      return;
    }
    const [dx, dz] = [wanted.x - person.x, wanted.z - person.z];
    const gained = pace ? ((x - person.x) * dx + (z - person.z) * dz) / pace : 0;
    const blocked = pace > 1e-3 && gained < pace * STUCK_PACE;
    person.stuck = Math.max(0, person.stuck + (blocked ? this.seconds : -this.seconds));
    if (person.stuck > STUCK_SECONDS) this.setStepping(person, true);
  }

  setStepping(person: Person, stepping: boolean) {
    Object.assign(person, { stepping, stuck: 0 });
    person.collider.setCollisionGroups(stepping ? STEPPING_GROUPS : PUSHER_GROUPS);
  }

  /** 物に押し返された人の、戻った先。歩いたとおりに進めたら null。 */
  heldBack(key: unknown): Point | null {
    const { x, z, wanted } = this.people.get(key);
    return Math.hypot(wanted.x - x, wanted.z - z) > 1e-3 ? { x, z } : null;
  }

  /**
   * 転がる物を囲いの中に留める。囲いは茂みが並ぶだけで、すき間は車が通れるほど広い。
   * 物理の壁でふさがないのは、となりへの通路の口まで閉じないよう、通ってよい範囲を1か所で決めるため。
   * bounce は、外へ向かう速さのうち、跳ね返す割合。
   */
  keepInside(body: RigidBody, radius: number, bounce = 0) {
    const at = body.translation();
    const { x, z } = resolvePosition(at, [], this.bounds, radius);
    const [dx, dz] = [x - at.x, z - at.z];
    const pushed = Math.hypot(dx, dz);
    if (!pushed) return;
    const v = body.linvel();
    const outward = Math.min(0, (v.x * dx + v.z * dz) / pushed) * (1 + bounce);
    // 戻した先の地面が高いと、埋まる
    const climb = Math.max(0, groundAt(x, z) - groundAt(at.x, at.z));
    body.setTranslation({ x, y: at.y + climb, z }, true);
    body.setLinvel({ x: v.x - (outward * dx) / pushed, y: v.y, z: v.z - (outward * dz) / pushed }, true);
  }

  isInside({ x, y, z }: Point3) {
    return y > -0.5 && this.bounds.some((b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);
  }
}
