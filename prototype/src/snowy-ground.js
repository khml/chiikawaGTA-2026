// 雪の日に、地面を少しずつ白くする。形を足さず、地面の色を描く式だけで表す。
import { MeshToonNodeMaterial } from "three/webgpu";
import * as THREE from "three";
import { attribute, color, float, mix, positionWorld, smoothstep, texture, uniform, vec2 } from "three/tsl";
import { gradientMap } from "./style.js";

const SNOW = "#eef4fb";
const MAP_CELLS = 512;
// 腰より低い物の下にも雪は吹き込む。観覧車や高い枝は、下の地面を覆うほどではない
const ROOF_METERS = { least: 1.2, most: 7 };

// エリアの中心から、建物のある端まで
const MARGIN_METERS = 40;

/** 積もった雪。0〜1。 */
const cover = uniform(0);
const origin = uniform(new THREE.Vector2());
const span = uniform(1);
const roofs = new THREE.DataTexture(new Uint8Array(MAP_CELLS ** 2), MAP_CELLS, MAP_CELLS, THREE.RedFormat);
roofs.magFilter = roofs.minFilter = THREE.LinearFilter;
roofs.needsUpdate = true;

/** tone は地面の色、depth はそこに積もる深さ（0〜1）。 */
function whitened(tone, depth) {
  const { x, z } = positionWorld;
  // 一度に白くすると、色が切り替わっただけに見える。まだらに積もり、まだらに溶ける
  const lump = x.mul(0.9).add(z.mul(0.7).sin().mul(1.6)).sin().add(z.mul(1.1).add(x.mul(0.5).sin().mul(1.9)).sin()).mul(0.25).add(0.5);
  const late = lump.mul(0.7);
  const open = float(1).sub(texture(roofs, vec2(x, z).sub(origin).div(span)).r);
  return mix(tone, color(SNOW), smoothstep(late, late.add(0.3), cover).mul(depth).mul(open));
}

/** 形ごとに色と積もる深さを変えた地面。頂点に color と snow を持つ形に使う。 */
export function mixedGround() {
  const material = new MeshToonNodeMaterial({ gradientMap });
  material.colorNode = whitened(/** @type {any} */ (attribute)("color", "vec3"), /** @type {any} */ (attribute)("snow", "float"));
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
    for (const { area: { center } } of views) {
      const half = MARGIN_METERS;
      box.expandByPoint(new THREE.Vector2(center.x - half, center.z - half)).expandByPoint(new THREE.Vector2(center.x + half, center.z + half));
    }
    origin.value.copy(box.min);
    span.value = Math.max(box.max.x - box.min.x, box.max.y - box.min.y);
  }

  /** まだの所があれば、1エリア分を描き足す。 */
  drawNext() {
    const view = this.left.shift();
    if (!view) return;
    const plants = new Set([...(view.detail.userData.plants?.values() ?? [])].map(({ mesh }) => mesh));
    const corners = [0, 1, 2].map(() => new THREE.Vector3());
    const scale = MAP_CELLS / span.value;
    const mark = (mesh) => {
      const { index, attributes: { position } } = mesh.geometry;
      for (let i = 0; i < (index ?? position).count; i += 3) {
        corners.forEach((p, k) => p.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld));
        if (corners.some(({ y }) => y < ROOF_METERS.least || y > ROOF_METERS.most)) continue;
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
