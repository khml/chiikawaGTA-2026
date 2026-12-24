// 雪の日に、地面を少しずつ白くする。形を足さず、地面の色を描く式だけで表す。
import { MeshToonNodeMaterial } from "three/webgpu";
import * as THREE from "three";
import { attribute, color, float, mix, positionWorld, smoothstep, texture, uniform, vec2 } from "three/tsl";
import { gradientMap } from "./style.js";

const SNOW = "#eef4fb";
// 町が南北に長くても、屋根の形が崩れない細かさにする
const MAP_CELLS = 704;
// 腰より低い物の下にも雪は吹き込む。観覧車や高い枝は、下の地面を覆うほどではない
const ROOF_METERS = { least: 1.2, most: 7 };

// エリアの中心から、建物のある端まで
const MARGIN_METERS = 40;
// 高い所ほど早く積もる。1mあたりに増える倍率
const LEAD_PER_METER = 0.15;

/** 頂点の高さに合わせた、lead の値。 */
export function snowLead(positions) {
  const lead = new Float32Array(positions.count);
  for (let i = 0; i < lead.length; i++) lead[i] = 1 + Math.max(0, positions.getY(i)) * LEAD_PER_METER;
  return new THREE.BufferAttribute(lead, 1);
}

/** 積もった雪。0〜1。 */
const cover = uniform(0);
const origin = uniform(new THREE.Vector2());
const span = uniform(1);
const roofs = new THREE.DataTexture(new Uint8Array(MAP_CELLS ** 2), MAP_CELLS, MAP_CELLS, THREE.RedFormat);
roofs.magFilter = roofs.minFilter = THREE.LinearFilter;
roofs.needsUpdate = true;

/** tone は地面の色、depth はそこに積もる深さ（0〜1）、lead は積もる早さの倍率。 */
function whitened(tone, depth, lead = float(1)) {
  const { x, z } = positionWorld;
  // 一度に白くすると、色が切り替わっただけに見える。まだらに積もり、まだらに溶ける
  const lump = x.mul(0.9).add(z.mul(0.7).sin().mul(1.6)).sin().add(z.mul(1.1).add(x.mul(0.5).sin().mul(1.9)).sin()).mul(0.25).add(0.5);
  const late = lump.mul(0.7);
  const open = float(1).sub(texture(roofs, vec2(x, z).sub(origin).div(span)).r);
  return mix(tone, color(SNOW), smoothstep(late, late.add(0.3), cover.mul(lead)).mul(depth).mul(open));
}

/** 形ごとに色と積もる深さを変えた地面。頂点に color と snow を持つ形に使う。 */
export function mixedGround() {
  const material = new MeshToonNodeMaterial({ gradientMap });
  material.colorNode = whitened(/** @type {any} */ (attribute)("color", "vec3"), /** @type {any} */ (attribute)("snow", "float"));
  return material;
}

/** 高さのある地面。mixedGround の値に加えて lead を持つ形に使い、高い所から先に積もらせる。 */
export function slopeGround() {
  const material = new MeshToonNodeMaterial({ gradientMap });
  const of = /** @type {any} */ (attribute);
  material.colorNode = whitened(of("color", "vec3"), of("snow", "float"), of("lead", "float"));
  return material;
}

/** 町全体の下に敷く草地。 */
export function plainGround(tone) {
  const material = new MeshToonNodeMaterial({ gradientMap });
  material.colorNode = whitened(color(tone), float(1));
  return material;
}

export function setSnowCover(amount) {
  cover.value = amount;
}

/**
 * 三角形が上から覆う、ますの番号を渡す。
 * @param {{ x: number, z: number }[]} corners
 * @param {number} cells
 * @param {(cell: number) => void} visit
 */
export function eachCovered([a, b, c], cells, visit) {
  const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
  if (!area) return;
  const range = (axis) => [
    Math.max(0, Math.ceil(Math.min(a[axis], b[axis], c[axis]) - 0.5)),
    Math.min(cells - 1, Math.floor(Math.max(a[axis], b[axis], c[axis]) - 0.5)),
  ];
  const [[left, right], [top, bottom]] = [range("x"), range("z")];
  for (let iz = top; iz <= bottom; iz++) {
    for (let ix = left; ix <= right; ix++) {
      const [x, z] = [ix + 0.5, iz + 0.5];
      const u = ((b.x - x) * (c.z - z) - (c.x - x) * (b.z - z)) / area;
      const v = ((c.x - x) * (a.z - z) - (a.x - x) * (c.z - z)) / area;
      if (u >= 0 && v >= 0 && u + v <= 1) visit(iz * cells + ix);
    }
  }
}

/** 屋根の下に雪を積もらせないための、真上から見た地図。町が大きいので、作る所を1エリアずつに分ける。 */
export class RoofMap {
  /** views はエリアの見た目の並び。 */
  constructor(views) {
    this.left = [...views];
    const box = new THREE.Box2();
    for (const { area: { center, half: own } } of views) {
      const half = Math.max(MARGIN_METERS, own);
      box.expandByPoint(new THREE.Vector2(center.x - half, center.z - half)).expandByPoint(new THREE.Vector2(center.x + half, center.z + half));
    }
    origin.value.copy(box.min);
    span.value = Math.max(box.max.x - box.min.x, box.max.y - box.min.y);
  }

  /** 景色のそろった所でまだの所があれば、1エリア分を描き足す。 */
  drawNext() {
    const next = this.left.findIndex(({ built }) => built);
    if (next < 0) return;
    const [view] = this.left.splice(next, 1);
    const plants = new Set([...(view.detail.userData.plants?.values() ?? [])].map(({ mesh }) => mesh));
    const corners = [0, 1, 2].map(() => new THREE.Vector3());
    const scale = MAP_CELLS / span.value;
    const { center, local: { heightAt } } = view.area;
    // 坂の上の低い物を、屋根と数えない
    const rise = ({ x, z }) => (heightAt ? Math.max(0, heightAt(x - center.x, z - center.z)) : 0);
    const mark = (mesh) => {
      const { index, attributes: { position } } = mesh.geometry;
      for (let i = 0; i < (index ?? position).count; i += 3) {
        corners.forEach((p, k) => p.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld));
        if (corners.some((p) => p.y - rise(p) < ROOF_METERS.least || p.y - rise(p) > ROOF_METERS.most)) continue;
        for (const p of corners) p.set((p.x - origin.value.x) * scale, p.y, (p.z - origin.value.y) * scale);
        eachCovered(corners, MAP_CELLS, (cell) => (roofs.image.data[cell] = 255));
      }
    };
    const walk = (object) => {
      if (plants.has(object)) return;
      // 輪郭線は塗りと同じ形
      if (object.isMesh && !object.isInstancedMesh && object.castShadow) mark(object);
      object.children.forEach(walk);
    };
    view.detail.updateMatrixWorld(true);
    walk(view.detail);
    roofs.needsUpdate = true;
  }
}
