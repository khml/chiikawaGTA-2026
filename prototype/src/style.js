// 原作の絵に近づけるための、2段階の塗りと茶色い輪郭線。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const INK = "#5b4636";
export const SKY = "#dceff6";

const gradientMap = new THREE.DataTexture(new Uint8Array([90, 255]), 2, 1, THREE.RedFormat);
gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter;
gradientMap.needsUpdate = true;

export const toon = (options) =>
  new THREE.MeshToonMaterial({ gradientMap, ...(typeof options === "string" ? { color: options } : options) });

const UNLIT = Symbol("unlit");
/** 光に反応しない素材の明るさ。これを掛けないと、夜に線や波だけが浮いて見える。昼は白（変化なし）。 */
export const unlitShade = { value: new THREE.Color(1, 1, 1) };
const unshaded = { value: new THREE.Color(1, 1, 1) };

// エリアが素材を作るたびに指定しなくて済むよう、MeshBasicMaterial すべてに効かせる。
// 自分で光る物は userData.glow = true にする
THREE.MeshBasicMaterial.prototype[UNLIT] = function (shader) {
  shader.uniforms.unlitShade = this.userData.glow ? unshaded : unlitShade;
  shader.fragmentShader = `uniform vec3 unlitShade;\n${shader.fragmentShader}`
    .replace("#include <opaque_fragment>", "outgoingLight *= unlitShade;\n#include <opaque_fragment>");
};
THREE.MeshBasicMaterial.prototype.onBeforeCompile = THREE.MeshBasicMaterial.prototype[UNLIT];

/** 裏返した少し大きい形を重ねて線に見せる。線の太さは、遠くでも消えず近くでも太すぎない範囲で変える。 */
function inkMaterial(color) {
  const material = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  material.onBeforeCompile = function (shader) {
    this[UNLIT](shader);
    shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", `
      #include <project_vertex>
      #ifdef USE_SKINNING
        vec3 inkNormal = objectNormal;
      #else
        vec3 inkNormal = normal;
      #endif
      mvPosition.xyz += normalize(normalMatrix * inkNormal) * clamp(-mvPosition.z * 0.0032, 0.008, 0.05);
      gl_Position = projectionMatrix * mvPosition;`);
  };
  return material;
}

export function addInk(mesh, color = INK) {
  const line = mesh.isSkinnedMesh
    ? new THREE.SkinnedMesh(mesh.geometry, inkMaterial(color))
    : new THREE.Mesh(mesh.geometry, inkMaterial(color));
  if (mesh.isSkinnedMesh) {
    line.bind(mesh.skeleton, mesh.bindMatrix);
    line.frustumCulled = false;
    line.position.copy(mesh.position);
    line.quaternion.copy(mesh.quaternion);
    line.scale.copy(mesh.scale);
    mesh.parent.add(line);
  } else mesh.add(line);
  // 影や当たり判定は元の形だけで足りる
  line.raycast = () => {};
  return mesh;
}

/** 色の違う部品を1つの形にまとめる。部品ごとに描くと、草原全体では描画の回数が多すぎる。 */
export class Sculpture {
  constructor() {
    this.parts = [];
  }

  add(geometry, color, [x, y, z] = [0, 0, 0], { rotate = [0, 0, 0], scale = [1, 1, 1] } = {}) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const name of Object.keys(part.attributes)) if (!["position", "normal"].includes(name)) part.deleteAttribute(name);
    part.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotate)), new THREE.Vector3(...scale)));
    const { r, g, b } = new THREE.Color(color);
    const count = part.attributes.position.count;
    part.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 3).map((_, i) => [r, g, b][i % 3]), 3));
    this.parts.push(part);
    return this;
  }

  geometry() {
    const merged = mergeGeometries(this.parts);
    merged.computeBoundingSphere();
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
