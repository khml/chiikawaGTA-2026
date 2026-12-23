// 原作の絵に近づけるための、2段階の塗りと茶色い輪郭線。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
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

function mergeParts(recipes) {
  const merged = mergeGeometries(recipes.map(({ geometry, color, matrix }) => {
    // clone は、角の丸い箱を一から組み立て直してから写すので、使わない
    const part = geometry.index ? geometry.toNonIndexed() : new THREE.BufferGeometry().copy(geometry);
    for (const name of Object.keys(part.attributes)) if (!["position", "normal"].includes(name)) part.deleteAttribute(name);
    part.applyMatrix4(matrix);
    return part.setAttribute("color", evenColor(part.attributes.position.count, new THREE.Color(color)));
  }));
  merged.computeBoundingSphere();
  return merged;
}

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
