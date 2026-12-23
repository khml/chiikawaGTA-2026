// 車がぶつかった植物を、倒す、つぶす、散らす。時間がたって戻るときは、芽から育てる。
import * as THREE from "three";
import { BREAK_STYLES, breakPose, fallAxis, growth } from "../breaking.ts";
import { place } from "../style.js";
import { stumpGeometry } from "./plants.js";

// 幹の根元の半径と、葉のある高さ。どちらも植物の大きさに対する割合
const TRUNKS = { tree: { radius: 0.3, crown: 2.1 }, palm: { radius: 0.19, crown: 3 }, wood: { radius: 0.42, crown: 4.7 } };
// 切り株の形の、根元の半径
const STUMP_RADIUS = 0.95;
const GREENS = ["#a9c889", "#c3dc9f", "#8fb872"];
// 触れただけでは、囲いの茂みは揺れない
const BRUSH_SPEED = 1;
const HEDGE_LEAVES = { height: 1.1, life: 1.1 };

const UP = new THREE.Vector3(0, 1, 0);

export class PlantBreak {
  /** roots は plantAll で植えた先の並び。粒は debris に出す。 */
  constructor(destruction, roots, debris) {
    this.debris = debris;
    this.plants = new Map();
    this.add(roots);
    this.moving = new Set();
    this.spin = new THREE.Quaternion();
    this.stumpShape = stumpGeometry();
    this.listen(destruction);
  }

  /** @returns {Record<string, string>} 壊れる種類ごとの動き。 */
  get styles() {
    return BREAK_STYLES;
  }

  /** あとからできた景色の分を足す。 */
  add(roots) {
    for (const [id, plant] of this.collect(roots)) {
      const { mesh } = plant;
      plant.home ??= { position: mesh.position.clone(), turn: mesh.quaternion.clone(), size: mesh.scale.x };
      this.plants.set(id, plant);
    }
  }

  collect(roots) {
    return new Map(roots.flatMap((root) => [...(root.userData.plants ?? [])]));
  }

  listen(destruction) {
    destruction.register(Object.keys(this.styles), {
      broke: (event) => this.broke(event), restored: ({ id }) => this.restored(id),
    });
    destruction.register(["hedge"], { hit: (event) => this.brushed(event) });
  }

  broke({ id, kind, target, direction }) {
    const plant = this.plants.get(id);
    if (!plant) return;
    const axis = fallAxis(direction);
    Object.assign(plant, {
      kind, seconds: 0, growing: false, direction, axis: new THREE.Vector3(axis.x, axis.y, axis.z).normalize(),
    });
    this.moving.add(plant);
    if (TRUNKS[kind]) this.stumpOf(plant, kind).visible = true;
    for (const light of plant.lights ?? []) light.visible = false;
    this.scatter(plant, target, direction);
  }

  restored(id) {
    const plant = this.plants.get(id);
    if (!plant) return;
    Object.assign(plant, { seconds: 0, growing: true });
    if (plant.stump) plant.stump.visible = false;
    for (const light of plant.lights ?? []) light.visible = true;
    this.moving.add(plant);
    this.pose(plant);
  }

  brushed({ point, speed, direction }) {
    if (speed < BRUSH_SPEED) return;
    this.debris.emit({ x: point.x, y: HEDGE_LEAVES.height, z: point.z },
      { colors: GREENS, count: 6, push: { x: -direction.x, z: -direction.z }, life: HEDGE_LEAVES.life });
  }

  stumpOf(plant, kind) {
    const { mesh, home } = plant;
    plant.stump ??= place(this.stumpShape, mesh.parent, {
      x: mesh.position.x, z: mesh.position.z, turn: mesh.rotation.y, size: (TRUNKS[kind].radius * home.size) / STUMP_RADIUS,
    });
    return plant.stump;
  }

  /**
   * 種類ごとの葉、花びら、かさを飛ばす。target は世界座標の当たり判定。
   * @param {any} plant
   * @param {{ x: number, z: number }} target
   * @param {{ x: number, z: number }} direction
   */
  scatter({ kind, mesh, home, variant, burst }, { x, z }, direction) {
    const { size } = home;
    const push = { x: direction.x * 2, z: direction.z * 2 };
    const emit = (height, options) => this.debris.emit({ x, y: height * size, z }, { push, ...options });
    const leaf = mesh.userData.leaf?.color;
    if (kind === "bush") emit(0.6, { colors: [leaf, ...GREENS.slice(1)], count: 22, radius: size, speed: 2.6, up: 3 });
    if (TRUNKS[kind]) {
      emit(TRUNKS[kind].crown, { colors: [leaf, ...GREENS.slice(1)], count: 24, radius: size * 0.9, size: 0.17, life: 2.2 });
    }
    if (kind === "hibiscus") {
      emit(0.7, { colors: burst, count: 20, radius: size * 0.6, up: 4 });
      emit(0.4, { colors: GREENS, count: 6, radius: size * 0.5 });
    }
    if (kind === "toadstool") {
      const color = burst[variant % burst.length];
      // 大中小の3本のかさ。半径は見た目の形（大きな森）に合わせる
      for (const [cap, height] of [[1.04, 1.8], [0.52, 0.9], [0.35, 0.6]]) {
        emit(height, {
          shape: "cap", colors: [color], size: cap * size, radius: size * 0.4,
          speed: 1.6, up: 4, gravity: 9, drag: 0.6,
        });
      }
      emit(1, { colors: [color, "#fffaf0"], count: 10, radius: size * 0.6 });
    }
  }

  pose(plant) {
    const { mesh, home, axis, kind, seconds, growing } = plant;
    const { position, turn, size } = home;
    if (growing) {
      const grown = growth(seconds);
      mesh.visible = true;
      mesh.position.copy(position);
      mesh.quaternion.copy(turn);
      mesh.scale.setScalar(size * grown.size);
      return !grown.done;
    }
    const { tip, wide, high, visible, slide = 0, rise = 0, spin = 0 } = breakPose(this.styles[kind], seconds);
    mesh.visible = visible;
    const { x, z } = plant.direction;
    mesh.position.set(position.x + x * slide, position.y + rise, position.z + z * slide);
    mesh.quaternion.setFromAxisAngle(axis, tip).multiply(turn).premultiply(this.spin.setFromAxisAngle(UP, spin));
    mesh.scale.set(size * wide, size * high, size * wide);
    return visible;
  }

  update(dt) {
    for (const plant of this.moving) {
      plant.seconds += dt;
      if (!this.pose(plant)) this.moving.delete(plant);
    }
  }
}
