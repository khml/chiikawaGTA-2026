// 水に入ったキャラのまわり。広がる波の輪、しぶき、体に付ける浮き輪。
import * as THREE from "three";
import { place, Sculpture } from "../style.js";

const RING_LIMIT = 48;
const RING_SECONDS = 1.7;
const STROKE_SECONDS = 0.34;
const REST_SECONDS = 1.3;
// 加算で重ねるので、時間とともに黒へ近づけると消えていく
const DAY = new THREE.Color("#8a9a98");
const NIGHT = new THREE.Color("#4fd0d8");
const DROPS = ["#ffffff", "#d8f6f5", "#b5ebea"];

/** 体に付ける浮き輪。+Z が前。 */
export function createSwimRing() {
  const s = new Sculpture();
  for (let i = 0; i < 8; i++) {
    s.add(new THREE.TorusGeometry(0.47, 0.14, 8, 5, Math.PI / 4), i % 2 ? "#fffaf0" : "#ff8fa3", [0, 0, 0], { rotate: [Math.PI / 2, 0, (i * Math.PI) / 4] });
  }
  return place(s.geometry(), new THREE.Group(), { y: 0.4 });
}

export class WaterMarks {
  constructor(scene, debris) {
    this.debris = debris;
    this.rings = [];
    this.waits = new Map();
    const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
    material.userData.glow = true;
    this.mesh = new THREE.InstancedMesh(new THREE.RingGeometry(0.91, 1, 32).rotateX(-Math.PI / 2), material, RING_LIMIT);
    // 色の入れ物がないまま一度描くと、あとから足した色が使われない
    for (let i = 0; i < RING_LIMIT; i++) this.mesh.setColorAt(i, DAY);
    this.mesh.count = 0;
    // 0個でも見せておくと、描く準備の計算が1つ分かかる
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.pose = new THREE.Object3D();
    this.color = new THREE.Color();
    scene.add(this.mesh);
  }

  ring({ x, z }, size) {
    this.rings.push({ x, z, size, age: 0 });
    if (this.rings.length > RING_LIMIT) this.rings.shift();
  }

  drops({ x, z }, count, up) {
    this.debris.emit({ x, y: 0.1, z }, { colors: DROPS, count, size: 0.06, radius: 0.3, speed: up * 0.45, up, life: 0.6 });
  }

  /** night は夜の深さ（0〜1）。戻り値は、このコマで水へ跳び込んだキャラ。 */
  update(dt, characters, night) {
    const divers = [];
    for (const character of characters) {
      const { depth, position, speed, swimming } = character;
      if (character.riding || depth === 0 || position.y > 0.05) {
        this.waits.delete(character);
        continue;
      }
      if (character.splash) {
        divers.push(character);
        this.drops(position, 16, 3);
        for (const size of [0.8, 1.2, 1.7]) this.ring(position, size);
      }
      const moving = speed > 0.15;
      const wait = Math.min(this.waits.get(character) ?? 0, moving ? STROKE_SECONDS : REST_SECONDS) - dt;
      this.waits.set(character, wait);
      if (wait > 0 || (!moving && !swimming)) continue;
      this.waits.set(character, moving ? STROKE_SECONDS : REST_SECONDS);
      this.ring(position, swimming ? 0.95 : 0.55);
      if (moving) this.drops(position, swimming ? 3 : 2, 1.4);
    }
    this.draw(dt, night);
    return divers;
  }

  draw(dt, night) {
    for (const ring of this.rings) ring.age += dt;
    this.rings = this.rings.filter(({ age }) => age < RING_SECONDS);
    this.rings.forEach(({ x, z, size, age }, i) => {
      const t = age / RING_SECONDS;
      this.pose.position.set(x, 0.036, z);
      this.pose.scale.setScalar(size * (0.35 + 0.65 * Math.sqrt(t)));
      this.pose.updateMatrix();
      this.mesh.setMatrixAt(i, this.pose.matrix);
      this.mesh.setColorAt(i, this.color.copy(DAY).lerp(NIGHT, night).multiplyScalar((1 - t) ** 1.5));
    });
    this.mesh.count = this.rings.length;
    this.mesh.visible = this.mesh.count > 0;
    if (!this.mesh.visible) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}
