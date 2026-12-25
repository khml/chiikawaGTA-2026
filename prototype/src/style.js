// 原作の絵に近づけるための、2段階の塗りと茶色い輪郭線。
import * as THREE from "three";
import { coarsePart, rememberCoarse } from "./coarse.js";
import { InkMaterial } from "./materials.js";

export const INK = "#5b4636";
export const SKY = "#dceff6";

export const gradientMap = new THREE.DataTexture(new Uint8Array([90, 255]), 2, 1, THREE.RedFormat);
gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter;
gradientMap.needsUpdate = true;

export const toon = (options) =>
  new THREE.MeshToonMaterial({ gradientMap, ...(typeof options === "string" ? { color: options } : options) });

export function addInk(mesh, color = INK) {
  const line = mesh.isSkinnedMesh
    ? new THREE.SkinnedMesh(mesh.geometry, new InkMaterial(color))
    : new THREE.Mesh(mesh.geometry, new InkMaterial(color));
  if (mesh.isSkinnedMesh) {
    /** @type {any} */ (line).bind(mesh.skeleton, mesh.bindMatrix);
    line.frustumCulled = false;
    line.position.copy(mesh.position);
    line.quaternion.copy(mesh.quaternion);
    line.scale.copy(mesh.scale);
    mesh.parent.add(line);
  } else {
    line.matrixAutoUpdate = false;
    mesh.add(line);
  }
  // 影や当たり判定は元の形だけで足りる
  line.raycast = () => {};
  return mesh;
}

/** 頂点のすべてに同じ色を付けるための値。 */
export function evenColor(count, { r, g, b }) {
  // 起動のたびに数十万の頂点へ付けるので、1つずつ配列を作る書き方にはしない
  const values = new Float32Array(count * 3);
  for (let i = 0; i < values.length; i += 3) {
    values[i] = r;
    values[i + 1] = g;
    values[i + 2] = b;
  }
  return new THREE.BufferAttribute(values, 3);
}

const colors = new Map();
/** 色の名前を読み解いたもの。同じ色を、起動のたびに何千回も読み解かない。返した値は書き換えないこと。 */
function colorOf(name) {
  if (typeof name !== "string") return new THREE.Color(name);
  if (!colors.has(name)) colors.set(name, new THREE.Color(name));
  return colors.get(name);
}

// mergeGeometries に渡すと、部品ごとに配列を何度も作り直す。起動のたびに町じゅうの物で使うので、まとめた先へ直接書く。
// Vector3 の toArray も使わない。いろいろな種類の配列に使われる関数なので、ブラウザで遅くなる
export function mergeParts(recipes) {
  const total = recipes.reduce((sum, { geometry }) => sum + (geometry.index ?? geometry.attributes.position).count, 0);
  const [positions, normals, tints] = [0, 1, 2].map(() => new Float32Array(total * 3));
  const upright = new THREE.Matrix3();
  let at = 0;
  for (const { geometry, color, matrix } of recipes) {
    const { index, attributes: { position, normal } } = geometry;
    const tint = colorOf(color);
    const m = matrix.elements;
    const n = upright.getNormalMatrix(matrix).elements;
    const count = (index ?? position).count;
    for (let i = 0; i < count; i++, at += 3) {
      const from = index ? index.getX(i) : i;
      const x = position.getX(from);
      const y = position.getY(from);
      const z = position.getZ(from);
      positions[at] = m[0] * x + m[4] * y + m[8] * z + m[12];
      positions[at + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      positions[at + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      const u = normal.getX(from);
      const v = normal.getY(from);
      const w = normal.getZ(from);
      const a = n[0] * u + n[3] * v + n[6] * w;
      const b = n[1] * u + n[4] * v + n[7] * w;
      const c = n[2] * u + n[5] * v + n[8] * w;
      const unit = 1 / (Math.sqrt(a * a + b * b + c * c) || 1);
      normals[at] = a * unit;
      normals[at + 1] = b * unit;
      normals[at + 2] = c * unit;
      tints[at] = tint.r;
      tints[at + 1] = tint.g;
      tints[at + 2] = tint.b;
    }
  }
  const merged = new THREE.BufferGeometry();
  for (const [name, values] of Object.entries({ position: positions, normal: normals, color: tints })) merged.setAttribute(name, new THREE.BufferAttribute(values, 3));
  merged.computeBoundingSphere();
  return merged;
}

const beforePaint = new WeakMap();
/** 季節の色などに塗り替える前の色を覚える。 */
export const rememberColors = (attribute, colors) => beforePaint.set(attribute, colors);
/** 塗り替える前の、頂点の色。書き換えないこと。 */
export const firstColors = (attribute) => beforePaint.get(attribute) ?? attribute.array;

/** 色の違う部品を1つの形にまとめる。部品ごとに描くと、草原全体では描画の回数が多すぎる。 */
export class Sculpture {
  constructor() {
    this.parts = [];
  }

  add(geometry, color, [x, y, z] = [0, 0, 0], { rotate = [0, 0, 0], scale = [1, 1, 1] } = {}) {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotate)), new THREE.Vector3(...scale));
    this.parts.push({ geometry, color, matrix });
    return this;
  }

  geometry() {
    const parts = [...this.parts];
    const merged = mergeParts(parts);
    rememberCoarse(merged, () => mergeParts(parts.map((part) => ({ ...part, geometry: coarsePart(part.geometry) }))));
    return merged;
  }
}

/** 頂点に色を持つ形を、塗りと輪郭線つきで置く。 */
export function place(geometry, parent, { x = 0, y = 0, z = 0, turn = 0, size = 1, ink = INK } = {}) {
  const mesh = new THREE.Mesh(geometry, toon({ vertexColors: true }));
  mesh.position.set(x, y, z);
  mesh.rotation.y = turn;
  mesh.scale.setScalar(size);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (ink) addInk(mesh, ink);
  parent.add(mesh);
  return mesh;
}

/** 文字の看板。 */
export function signTexture(text, { color = "#6b4a2f", background = "#fffaf0", width = 320, height = 88 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext("2d");
  c.fillStyle = background;
  c.fillRect(0, 0, width, height);
  c.fillStyle = color;
  c.font = `bold ${height * 0.58}px system-ui, "Hiragino Maru Gothic ProN", "Noto Sans JP", sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, width / 2, height * 0.54, width - 24);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
