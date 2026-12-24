// 車の高さ、傾き、横転。ふだんの進み方は vehicle.ts が決め、ここは車体の重さと足まわりだけを受け持つ。
// 進み方まで物理に任せないのは、依頼の時間や車の種類の性能が、今の走り方に合わせて決めてあるため。
import type { Collider, DynamicRayCastVehicleController, Quaternion, RigidBody, World } from "@dimforge/rapier3d-compat";
import RAPIER from "@dimforge/rapier3d-compat";
import type { Point, Rect } from "./movement.ts";
import { resolvePosition } from "./movement.ts";
import type { Physics } from "./physics.ts";
import { CAR_GROUPS, TUMBLING_GROUPS } from "./physics.ts";
import { groundAt } from "./terrain.ts";
import { TICK_SECONDS } from "./ticks.ts";
import { CAR_RADIUS, type Pose } from "./vehicle.ts";

type Rotation = Pick<Quaternion, "x" | "y" | "z" | "w">;

const MASS = 300;
const HALF = { x: 0.7, y: 0.28, z: 1.2 };
/**
 * 平らな地面に止まり、車の重さで足まわりが縮んだときの、車体の中心の高さ。見た目の高さとの差に使う。
 * 足まわりの付け根や硬さを変えたら測り直す。ずれた分だけ、いつも地面に沈むか浮いて見える。
 */
export const REST_HEIGHT = 0.511;
// 置くときの高さ。足まわりが縮む前の高さから、少しだけ落として落ち着かせる
const DROP_HEIGHT = 0.62;
// 転がった車は物理の箱より屋根が高いので、裏返るほど見た目を持ち上げないと、屋根が地面に深く埋まる
const ROLLED_LIFT = 0.109;
const WHEELS = [[-0.62, 0.8], [0.62, 0.8], [-0.62, -0.8], [0.62, -0.8]];
const WHEEL_RADIUS = 0.3;
const SUSPENSION = 0.22;
// 坂のふもとや曲がり角では、足まわりが縮みきる前にタイヤが地面へ食い込む。これより深くは見せない
const SEEN_SINK = 0.02;
// 車体の上向きが、これより寝たら横転。戻すほうを高くして、境目で行き来しないようにする
const TUMBLE_BELOW = 0.45;
const UPRIGHT_ABOVE = 0.85;
const AT_REST = 0.35;
const JUMP_METERS = 1;
// 行き先が変わらず、揺れもこれより小さい間がこれだけ続いたら、休ませる。揺れの途中で休ませると、傾いたまま止まって見える
const CALM_SPEED = 0.1;
const CALM_TURN = 0.02;
const CALM_SECONDS = 0.5;
// 当たった勢いのうち、車体を傾ける分
const HIT_ROLL = 0.22;
const HIT_LIFT = 0.14;

const yaw = (heading: number): Rotation => ({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) });
const upOf = ({ x, z }: Point) => 1 - 2 * (x * x + z * z);
export const headingOf = ({ x, y, z, w }: Rotation) => Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));

const multiply = (a: Rotation, b: Rotation): Rotation => ({
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
});
const turned = (q: Rotation, { x, y, z }: Point & { y: number }) => {
  const { x: rx, y: ry, z: rz } = multiply(multiply(q, { x, y, z, w: 0 }), { x: -q.x, y: -q.y, z: -q.z, w: q.w });
  return { x: rx, y: ry, z: rz };
};

export class CarBody {
  world: World;
  body: RigidBody;
  collider: Collider;
  wheels: DynamicRayCastVehicleController;
  tumbling = false;
  /** 今の刻みで進む速さと曲がる速さ。 */
  going = { x: 0, z: 0, turn: 0 };
  bounds: Rect[];
  /** 最後に受け取った行き先と、そのまま落ち着いている時間。 */
  parked: Pose = { x: NaN, z: NaN, heading: NaN };
  calm = 0;

  constructor(physics: Physics, { x, z, heading }: Pose) {
    this.world = physics.world;
    this.bounds = physics.bounds;
    this.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, groundAt(x, z) + DROP_HEIGHT, z)
      .setRotation(yaw(heading)).setAngularDamping(0.8).setCcdEnabled(true));
    this.collider = this.world.createCollider(RAPIER.ColliderDesc.cuboid(HALF.x, HALF.y, HALF.z).setMass(MASS)
      .setFriction(0.35).setRestitution(0.15).setCollisionGroups(CAR_GROUPS), this.body);
    this.wheels = this.world.createVehicleController(this.body);
    WHEELS.forEach(([wx, wz], i) => {
      this.wheels.addWheel({ x: wx, y: -0.05, z: wz }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, SUSPENSION, WHEEL_RADIUS);
      this.wheels.setWheelSuspensionStiffness(i, 38);
      this.wheels.setWheelSuspensionCompression(i, 3.2);
      this.wheels.setWheelSuspensionRelaxation(i, 4);
      this.wheels.setWheelFrictionSlip(i, 0);
    });
  }

  /** 車体の上向き。1で水平、0で真横、-1で裏返し。 */
  get up() {
    return upOf(this.body.rotation());
  }

  get grounded() {
    return WHEELS.some((_, i) => this.wheels.wheelIsInContact(i));
  }

  /** ひっくり返ったまま止まっていて、起こせる。 */
  get stuck() {
    return this.tumbling && this.isStill();
  }

  /**
   * 止めてある車として休んでいる。姿は変わらないので、足まわりも見た目も計算しなくてよい。
   * 物が当たると、物理エンジンが起こす。
   */
  get resting() {
    return this.calm > CALM_SECONDS && this.body.isSleeping();
  }

  isStill(speed = AT_REST, turn = speed) {
    const [v, w] = [this.body.linvel(), this.body.angvel()];
    return Math.hypot(v.x, v.y, v.z) < speed && Math.hypot(w.x, w.y, w.z) < turn;
  }

  /** 計算を進める前に呼ぶ。pose は vehicle.ts が決めた、この刻みの行き先で、seconds 秒で着く。part は、次に進める長さ。 */
  follow({ x, z, heading }: Pose, seconds = TICK_SECONDS, part = seconds) {
    const { parked } = this;
    const moved = x !== parked.x || z !== parked.z || heading !== parked.heading;
    if (!moved && this.resting) return;
    if (moved || this.calm > CALM_SECONDS) this.calm = 0;
    this.parked = { x, z, heading };
    this.going = { x: 0, z: 0, turn: 0 };
    if (this.tumbling) return;
    const from = this.body.translation();
    const rotation = this.body.rotation();
    if (Math.hypot(x - from.x, z - from.z) > JUMP_METERS) {
      this.place({ x, z, heading });
      return;
    }
    const difference = heading - headingOf(rotation);
    const turn = Math.atan2(Math.sin(difference), Math.cos(difference));
    this.going = { x: (x - from.x) / seconds, z: (z - from.z) / seconds, turn: turn / seconds };
    this.keepOn(part);
  }

  /**
   * follow で決めた速さのまま、刻みの続きを進める。
   * 途中で物に止められても、遅れは取り戻さない。取り戻すと倍の速さで当たり、物が高く飛ぶ。
   */
  keepOn(part: number) {
    if (this.tumbling || this.resting) return;
    const { x, z, turn } = this.going;
    this.body.setLinvel({ x, y: this.body.linvel().y, z }, true);
    const w = this.body.angvel();
    this.body.setAngvel({ x: w.x, y: turn, z: w.z }, true);
    this.wheels.updateVehicle(part, undefined, CAR_GROUPS, (collider) => collider.handle !== this.collider.handle);
  }

  /** 計算を進めたあとに呼び、横転の始まりと終わり、休ませるかを決める。 */
  settle(seconds = TICK_SECONDS) {
    if (this.resting) return;
    if (!this.tumbling && this.up < TUMBLE_BELOW) this.setTumbling(true);
    else if (this.tumbling && this.up > UPRIGHT_ABOVE && this.isStill()) this.setTumbling(false);
    if (this.tumbling) this.keepInside();
    this.calm = !this.tumbling && this.isStill(CALM_SPEED, CALM_TURN) ? this.calm + seconds : 0;
    if (this.calm > CALM_SECONDS) this.body.sleep();
  }

  /**
   * 転がる車を囲いの中に留める。囲いは茂みが並ぶだけで、すき間は車が通れるほど広い。
   * 物理の壁でふさがないのは、となりへの通路の口まで閉じないよう、通ってよい範囲を1か所で決めるため。
   */
  keepInside() {
    const at = this.body.translation();
    const { x, z } = resolvePosition(at, [], this.bounds, CAR_RADIUS);
    const [dx, dz] = [x - at.x, z - at.z];
    const pushed = Math.hypot(dx, dz);
    if (!pushed) return;
    const v = this.body.linvel();
    const outward = Math.min(0, (v.x * dx + v.z * dz) / pushed);
    // 戻した先の地面が高いと、車体が埋まる
    const climb = Math.max(0, groundAt(x, z) - groundAt(at.x, at.z));
    this.body.setTranslation({ x, y: at.y + climb, z }, true);
    this.body.setLinvel({ x: v.x - (outward * dx) / pushed, y: v.y, z: v.z - (outward * dz) / pushed }, true);
  }

  setTumbling(tumbling: boolean) {
    this.tumbling = tumbling;
    // ふだんの壁は vehicle.ts が受け持つ。転がる間は任せられないので、壁にも当てる
    this.collider.setCollisionGroups(tumbling ? TUMBLING_GROUPS : CAR_GROUPS);
  }

  /** ぶつかった反動。direction は相手へ向かう水平の向き、speed は当たった速さ（m/s）。 */
  jolt(direction: Point, speed: number) {
    const push = MASS * speed;
    this.body.applyImpulse({ x: 0, y: push * HIT_LIFT, z: 0 }, true);
    // 相手の側が沈み、反対の側が浮く
    this.body.applyTorqueImpulse({ x: direction.z * push * HIT_ROLL, y: 0, z: -direction.x * push * HIT_ROLL }, true);
  }

  /** ひっくり返った車を、その場で起こす。 */
  right() {
    const { x, z } = this.body.translation();
    this.place({ x, z, heading: headingOf(this.body.rotation()) });
  }

  place({ x, z, heading }: Pose) {
    this.setTumbling(false);
    this.body.setTranslation({ x, y: groundAt(x, z) + DROP_HEIGHT + 0.05, z }, true);
    this.body.setRotation(yaw(heading), true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  /** 物理が決めた姿。shift は、平らな所に置いた見た目からのずれ。 */
  get pose() {
    const { x, y, z } = this.body.translation();
    const rotation = this.body.rotation();
    const heading = headingOf(rotation);
    // 見た目の原点は車体の中心の真下の地面にある。傾けると、その分だけ中心が横へずれる
    const tilt = multiply(rotation, yaw(-heading));
    const foot = turned(tilt, { x: 0, y: -REST_HEIGHT - (ROLLED_LIFT * (1 - this.up)) / 2, z: 0 });
    const shift = { x: foot.x, y: y + foot.y, z: foot.z };
    if (!this.tumbling) shift.y += this.sunk(rotation, { x: x + shift.x, y: shift.y, z: z + shift.z });
    return { x, z, shift, rotation, tilt, heading };
  }

  /** 見た目のタイヤが地面に食い込みすぎている高さ。at は見た目の原点。 */
  sunk(rotation: Rotation, at: Point & { y: number }) {
    return Math.max(0, ...WHEELS.map(([wx, wz]) => {
      const tire = turned(rotation, { x: wx, y: 0, z: wz });
      return groundAt(at.x + tire.x, at.z + tire.z) - SEEN_SINK - (at.y + tire.y);
    }));
  }

  remove() {
    this.world.removeVehicleController(this.wheels);
    this.world.removeRigidBody(this.body);
  }
}
