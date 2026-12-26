// 同じ形がたくさんある物を、形ごとにまとめて描く。1つずつ描くと、草原では描く回数の半分を占める。
import * as THREE from "three";
import { whenCoarse } from "./coarse.js";
import { InkMaterial } from "./materials.js";
import { toon } from "./style.js";

/** 代わりにまとめて描いている、元の物の層。カメラには映らない。 */
export const ORIGINAL_LAYER = 1;
/** 影だけを落とす物の層。影のカメラ（camera.js）だけに映る。 */
export const SHADOW_LAYER = 2;
/**
 * これより遠い物は、輪郭線を描かない。線は塗りと同じ数の三角形を使うが、ここまで離れると細い点の並びにしかならない。
 * 近づけると、川から見渡す町の木の線が目に見えて消える。
 */
export const INKED_METERS = 90;

/** 1つの形の写しの集まり。 */
class Batch {
  constructor(geometry, material, capacity) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    // 映る物だけを選んで入れる
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    // visible は true のまま始める。隠すと、起動のときの描く準備（drawing.js の order）から漏れる
    this.clear();
  }

  clear() {
    this.mesh.count = 0;
    this.changed = false;
  }

  put({ elements }) {
    const { array } = this.mesh.instanceMatrix;
    const from = this.mesh.count++ * 16;
    for (let i = 0; i < 16; i++) {
      const value = Math.fround(elements[i]);
      if (array[from + i] === value) continue;
      array[from + i] = value;
      this.changed = true;
    }
  }

  close() {
    // 空の物も、描く一覧に載ると1つ分の計算がかかる
    this.mesh.visible = this.mesh.count > 0;
    // 送り直すと、前のコマを描き終えるのを待つ機器がある。カメラが止まっている間は送らない
    if (this.changed) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// 影は塗りと別に持つ。画面と影では映る物が違い、1つの物の数を描く途中で切り替えると、もう片方の数が狂う
class Look {
  constructor(geometry, fill, ink, capacity) {
    this.fill = new Batch(geometry, fill, capacity);
    this.fill.mesh.receiveShadow = true;
    this.ink = ink && new Batch(geometry, ink, capacity);
    this.shadow = new Batch(geometry, fill, capacity);
    this.shadow.mesh.castShadow = true;
    this.shadow.mesh.layers.set(SHADOW_LAYER);
    this.batches = [this.fill, this.ink, this.shadow].filter(Boolean);
  }

  wear(geometry) {
    for (const { mesh } of this.batches) mesh.geometry = geometry;
  }
}

/**
 * place（style.js）で置いた物を、元の物の姿のとおりにまとめて描く。
 * 壊れる動き、隠す、透ける、粗い形への差し替えは、これまでどおり元の物に行えばよい。
 */
export class Herd {
  /**
   * @param {THREE.Mesh[]} originals
   * @param {{ gather(view: THREE.Frustum, shade: THREE.Frustum | null): void }[]} [scattered] 同じときに選り分ける、散らした物（scattered.js）
   */
  constructor(originals, scattered = []) {
    this.scattered = scattered;
    this.object = new THREE.Group();
    this.members = originals.map((mesh) => ({ mesh, line: /** @type {any} */ (mesh.children.find((o) => /** @type {any} */ (o).material?.side === THREE.BackSide)), kind: null, /** @type {{ ornament: THREE.Mesh, batch: Batch } | null} */ hung: null }));
    const kinds = new Map();
    for (const member of this.members) {
      const { mesh: { geometry }, line } = member;
      const key = `${geometry.uuid} ${line?.material.color.getHex()}`;
      if (!kinds.has(key)) kinds.set(key, { geometry, tone: line?.material.color, members: [] });
      kinds.get(key).members.push(member);
    }
    const fill = toon({ vertexColors: true });
    /** @type {Batch[]} */
    this.batches = [];
    for (const { geometry, tone, members } of kinds.values()) {
      const ink = tone && new InkMaterial(tone);
      const [fine, coarse] = [0, 1].map(() => new Look(geometry, fill, ink, members.length));
      // 入れ物は先に作り、形だけをあとで替える。起動の間に粗い形を作らせず、遊びの途中で物を足さない
      whenCoarse(geometry, (shape) => coarse.wear(shape));
      for (const member of members) member.kind = { geometry, fine, coarse };
      this.batches.push(...fine.batches, ...coarse.batches);
    }
    this.object.add(...this.batches.map(({ mesh }) => mesh));
  }

  /**
   * まとめて描く物に下げた、同じ形の飾りも、一緒にまとめて描く。隠す、透けるは、元の飾りと下げた先のとおりになる。
   * @param {THREE.Mesh[]} ornaments 下げた先の子で、置き方は下げた先と同じ物
   */
  hang(ornaments) {
    if (!ornaments.length) return;
    const [{ geometry, material }] = ornaments;
    // 元の素材は、下げた先が透けるときに書き換わる
    const batch = new Batch(geometry, /** @type {THREE.Material} */ (material).clone(), ornaments.length);
    const worn = new Map(ornaments.map((ornament) => [ornament.parent, ornament]));
    for (const member of this.members) {
      const ornament = worn.get(member.mesh);
      if (ornament) member.hung = { ornament, batch };
    }
    this.batches.push(batch);
    this.object.add(batch.mesh);
  }

  /**
   * いま映る物を集め直す。
   * @param {THREE.Frustum} view カメラに映る範囲
   * @param {THREE.Frustum | null} shade 影の範囲。影を描かないなら null
   * @param {THREE.Vector3} eye カメラの場所
   */
  gather(view, shade, eye) {
    const at = new THREE.Vector3();
    for (const batch of this.batches) batch.clear();
    for (const { mesh, line, kind, hung } of this.members) {
      // 1つずつ違う濃さで透けるので、その間だけは元の物を描く
      const faded = mesh.userData.opacity < 1;
      mesh.layers.set(faded ? 0 : ORIGINAL_LAYER);
      line?.layers.set(faded ? 0 : ORIGINAL_LAYER);
      hung?.ornament.layers.set(faded ? 0 : ORIGINAL_LAYER);
      if (faded || !mesh.visible) continue;
      // 壊れて動く物を、1コマ遅らせない
      mesh.updateWorldMatrix(false, false);
      const look = mesh.geometry === kind.geometry ? kind.fine : kind.coarse;
      if (view.intersectsObject(mesh)) {
        look.fill.put(mesh.matrixWorld);
        if (line?.visible && at.setFromMatrixPosition(mesh.matrixWorld).distanceTo(eye) < INKED_METERS) look.ink.put(mesh.matrixWorld);
        if (hung?.ornament.visible) hung.batch.put(mesh.matrixWorld);
      }
      if (shade?.intersectsObject(mesh)) look.shadow.put(mesh.matrixWorld);
    }
    for (const batch of this.batches) batch.close();
    for (const scattered of this.scattered) scattered.gather(view, shade);
  }
}

/**
 * 描く直前に呼ぶ、近くのエリアの物を集め直す関数を作る。
 * @param {THREE.PerspectiveCamera} camera
 * @param {THREE.DirectionalLight} sun
 */
export function createGathering(camera, sun) {
  const frustum = new THREE.Frustum();
  const matrix = new THREE.Matrix4();
  const eye = new THREE.Vector3();
  /** @param {{ herd: Herd }[]} views */
  return (views) => {
    camera.updateMatrixWorld();
    eye.setFromMatrixPosition(camera.matrixWorld);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const shaded = sun.castShadow && sun.shadow.autoUpdate;
    if (shaded) {
      sun.updateMatrixWorld();
      sun.target.updateMatrixWorld();
      sun.shadow.updateMatrices(sun);
    }
    const shade = shaded ? sun.shadow.getFrustum() : null;
    for (const { herd } of views) herd.gather(frustum, shade, eye);
    return { view: frustum, shade };
  };
}
