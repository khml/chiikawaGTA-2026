// 葉、花びら、かけらなどの粒を、形ごとに1回の描画でまとめて描く。壊れる物の見た目で共有する。
import * as THREE from "three";
import { DebrisPool } from "../debris.ts";
import { toon } from "../style.js";

/** 同時に出る数の上限。遠景の余裕が少ないので、1粒の面も少なくする。 */
export const DEBRIS_LIMITS = { flake: 140, cap: 12, chunk: 32, smoke: 48 };
// 消えるまでの最後の時間は、縮んでいく
const SHRINK_SECONDS = 0.35;

// 薄い1枚は裏からも見えないと、回るたびに消えて見える。光の向きに左右されないよう、明るさは周りに合わせるだけにする
const SHAPES = {
  flake: () => new THREE.Mesh(new THREE.CircleGeometry(1, 4).scale(1, 0.65, 1),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })),
  cap: () => new THREE.Mesh(new THREE.SphereGeometry(1, 14, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1),
    toon({ side: THREE.DoubleSide })),
  chunk: () => new THREE.Mesh(new THREE.OctahedronGeometry(1), toon({})),
  smoke: () => new THREE.Mesh(new THREE.SphereGeometry(1, 8, 5),
    toon({ transparent: true, opacity: 0.8, depthWrite: false })),
};

export class Debris {
  constructor(scene) {
    this.kinds = Object.fromEntries(Object.entries(SHAPES).map(([shape, make]) => {
      const { geometry, material } = make();
      const limit = DEBRIS_LIMITS[shape];
      const mesh = new THREE.InstancedMesh(geometry, material, limit);
      // 色の入れ物がないまま一度描くと、あとから足した色が使われない
      for (let i = 0; i < limit; i++) mesh.setColorAt(i, new THREE.Color());
      mesh.count = 0;
      mesh.visible = false;
      // 粒は町じゅうに出るので、最初の位置から求めた範囲で間引かれては困る
      mesh.frustumCulled = false;
      scene.add(mesh);
      return [shape, { mesh, pool: new DebrisPool(limit) }];
    }));
    this.pose = new THREE.Object3D();
    this.color = new THREE.Color();
  }

  /**
   * at（世界座標 {x,y,z}）から粒を出す。shape は "flake"（葉や花びら）、"cap"（丸いかさ）、"chunk"（かけら）、"smoke"（煙）。
   * ほかの指定は DebrisPool の emit と同じで、colors は必ず渡す。size は半径。
   * @param {{ x: number, y: number, z: number }} at
   * @param {Parameters<DebrisPool["emit"]>[1] & { shape?: string }} options
   */
  emit(at, { shape = "flake", ...options }) {
    this.kinds[shape].pool.emit(at, options);
  }

  /** 形ごとの動かし方を替える。pool は DebrisPool と同じ使い方をする。 */
  moveWith(shape, pool) {
    this.kinds[shape].pool = pool;
  }

  /** 今出ている粒の数。 */
  count(shape) {
    return this.kinds[shape].pool.alive.length;
  }

  update(dt) {
    for (const [shape, { mesh, pool }] of Object.entries(this.kinds)) {
      if (!pool.slots.length) continue;
      pool.step(dt);
      const { alive } = pool;
      alive.forEach((p, i) => {
        const scale = p.size * Math.min(1, (p.life - p.age) / SHRINK_SECONDS);
        this.pose.position.set(p.x, p.y, p.z);
        // 地面に落ちたら、葉は寝かせ、かさは起こす
        if (shape === "cap") this.pose.rotation.set(p.vy && p.angle * 0.7, p.angle, 0);
        else this.pose.rotation.set(p.vy ? p.angle * 0.7 : -Math.PI / 2, p.angle, 0);
        if (p.rotation) this.pose.quaternion.copy(p.rotation);
        this.pose.scale.set(.../** @type {[number, number, number]} */ (p.stretch)).multiplyScalar(scale);
        this.pose.updateMatrix();
        mesh.setMatrixAt(i, this.pose.matrix);
        mesh.setColorAt(i, this.color.set(p.color));
      });
      mesh.count = alive.length;
      mesh.visible = alive.length > 0;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
  }
}
