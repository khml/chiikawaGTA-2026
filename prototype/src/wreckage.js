// 車が壊した小物とかけらを、物理エンジンで倒し、飛ばし、転がす。
import * as THREE from "three";
import { fallAxis } from "./breaking.js";
import { DebrisPool } from "./debris.js";

/**
 * 物理で倒れる小物。mass は kg、carry は車の速さのうち物に移る割合、up は跳ね上がる速さ（m/s）。
 * slim は、竿の半分の太さ。布は竿の上のほうだけに付ける。全体を1つの箱にすると、底が広くて倒れない。
 */
export const WRECKS = {
  table: { mass: 14, carry: 0.9, up: 2.2 },
  desk: { mass: 18, carry: 0.8, up: 1.8 },
  signboard: { mass: 9, carry: 0.8, up: 1.5 },
  flag: { mass: 2, carry: 0.9, up: 2, slim: 0.05 },
  cart: { mass: 45, carry: 0.7, up: 1.6 },
  parasol: { mass: 4, carry: 0.9, up: 5 },
};
const MAX_SPEED = 9;
// 高い物ほど、根元を払われて大きく回る
const TIP = 0.45;
// 当たり判定が見た目より大きいと、浮いて止まって見える
const FIT = 0.92;
// 旗の布が付く高さ。竿の長さに対する割合
const CLOTH_FROM = 0.72;

/** PropBreak の toss に入れる。 */
export function createWreckage(physics) {
  return ({ mesh }, { kind, speed, direction }) => {
    const wreck = WRECKS[kind];
    if (!wreck) return null;
    mesh.updateWorldMatrix(true, true);
    const start = mesh.matrixWorld.clone();
    const [position, turn, scale] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
    start.decompose(position, turn, scale);
    const box = boundsWithin(mesh, start);
    const cloth = wreck.slim && box.clone();
    if (cloth) {
      cloth.min.y += (box.max.y - box.min.y) * CLOTH_FROM;
      box.min.x = box.min.z = -wreck.slim;
      box.max.x = box.max.z = wreck.slim;
    }
    const size = box.getSize(new THREE.Vector3()).multiply(scale);
    const center = box.getCenter(new THREE.Vector3());
    const at = center.clone().applyMatrix4(start);
    const body = physics.addLoose({
      shape: "box", half: size.toArray().map((n) => Math.max(0.04, (n / 2) * FIT)), mass: wreck.mass,
    }, at);
    if (cloth) {
      physics.addPart(body, cloth.getSize(new THREE.Vector3()).multiply(scale).toArray().map((n) => Math.max(0.03, n / 2)),
        cloth.getCenter(new THREE.Vector3()).sub(center).multiply(scale));
    }
    body.setRotation(turn, true);
    const push = Math.min(MAX_SPEED, speed) * wreck.carry;
    body.setLinvel({ x: direction.x * push, y: wreck.up, z: direction.z * push }, true);
    const axis = fallAxis(direction);
    // 車は低い所に当たるので、先が車のほうへ残るように倒れる
    const spin = -(push * TIP) / Math.max(0.5, size.y / 2);
    body.setAngvel({ x: axis.x * spin, y: 0, z: axis.z * spin }, true);

    const toLocal = mesh.parent.matrixWorld.clone().invert();
    const pose = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    let held = body;
    const release = () => {
      if (held) physics.remove(held);
      held = null;
    };
    return {
      release,
      follow() {
        if (!held) return;
        const p = held.translation();
        if (!physics.isInside(p)) {
          mesh.visible = false;
          release();
          return;
        }
        rotation.copy(held.rotation());
        position.copy(center).multiply(scale).applyQuaternion(rotation).negate().add(p);
        pose.compose(position, rotation, scale).premultiply(toLocal).decompose(mesh.position, mesh.quaternion, mesh.scale);
      },
    };
  };
}

/** mesh から見た、子も含めた大きさ。 */
function boundsWithin(mesh, world) {
  const inverse = world.clone().invert();
  const box = new THREE.Box3();
  mesh.traverse((o) => {
    if (!o.geometry) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(o.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld)));
  });
  return box;
}

/** 地面と壁で跳ねる、かけら。出方と数の上限は DebrisPool と同じ。 */
export class ChipPool extends DebrisPool {
  constructor(physics, limit) {
    super(limit);
    this.physics = physics;
  }

  emit(at, options) {
    const { count = 1 } = options;
    const first = this.next;
    const replaced = Array.from({ length: Math.min(count, this.limit) }, (_, i) => this.slots[(first + i) % this.limit]);
    super.emit(at, options);
    for (const old of replaced) this.drop(old);
    for (const p of this.slots) {
      if (p.body !== undefined) continue;
      p.life += LINGER_SECONDS;
      p.y = Math.max(p.y, p.size);
      p.body = this.physics.addChip(p.stretch.map((n) => n * p.size * 0.6), p, { x: p.vx, y: p.vy, z: p.vz },
        { x: p.spin, y: p.spin, z: -p.spin });
    }
  }

  drop(p) {
    if (!p?.body) return;
    this.physics.remove(p.body);
    p.body = null;
  }

  step(dt) {
    for (const p of this.slots) {
      if (!p.body) continue;
      p.age += dt;
      if (p.age >= p.life) {
        this.drop(p);
        continue;
      }
      Object.assign(p, p.body.translation());
      p.rotation = p.body.rotation();
    }
  }
}
// 転がって止まるところまで見えるよう、ただ落ちる粒より長く残す
const LINGER_SECONDS = 1.5;
