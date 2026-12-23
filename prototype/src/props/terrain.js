// 高さのあるエリアの見た目。平らに作った町の物を、地面の高さに乗せる。
// エリアの view.js が高さを気にせず書けるように、ここでまとめて持ち上げる。
import * as THREE from "three";
import { inSteps } from "../piecemeal.ts";
import { slopeGround, snowLead } from "../snowy-ground.js";

// 面を区切る幅。物理の面（physics.ts）と同じ細かさにして、足が浮いたり埋まったりしないようにする
const CELL = 0.5;
// 敷いた地面は、坂の面と区切り方が違うので、少し浮かせて下へ隠れないようにする
const LIFT = 0.02;
// 映らない所を描かずに済むように、面をこの幅の区画に分ける
const CHUNK = 15;
// これより短い辺の三角形は、角と辺の中点がどれも高さ0なら、平らとみなして割らない
const FLAT = 2;

const middleOf = (a, b) => a.clone().add(b).multiplyScalar(0.5);
// これより急な面は、草でなく土の色にする
const EARTH_FROM = 0.75;
// 町の下に敷いた地面と同じ色
const GRASS = new THREE.Color("#cbe0a2");
const EARTH = new THREE.Color("#d8b98c");
// 光の当たり方だけでは、ゆるい坂と平らな所が見分けにくいので、草の坂は傾きに合わせて濃くする
const SLOPE_GRASS = new THREE.Color("#a9c983");

/**
 * 坂と崖の面。平らな所は、町の下に敷いた地面が見えるので作らない。
 * @param {{ half: number, heightAt: (x: number, z: number) => number }} area
 * @param {{ cell?: number, chunk?: number }} [options] cell は面を区切る幅、chunk は1つの形にまとめる幅
 */
export const terrainSurface = inSteps(function* ({ half, heightAt }, { cell = CELL, chunk = CHUNK } = {}) {
  const cells = Math.ceil((half * 2) / cell);
  const step = (half * 2) / cells;
  const per = Math.min(cells, Math.round(chunk / step));
  const at = (column, row) => {
    const x = column * step - half;
    const z = row * step - half;
    return [x, Math.max(0, heightAt(x, z)), z];
  };
  const [ab, ac] = [new THREE.Vector3(), new THREE.Vector3()];
  const shade = new THREE.Color();
  const material = slopeGround();
  const surface = new THREE.Group();
  for (let left = 0; left < cells; left += per) {
    for (let top = 0; top < cells; top += per) {
      const positions = [];
      const colors = [];
      const triangle = (a, b, c) => {
        if (!a[1] && !b[1] && !c[1]) return;
        ab.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        ac.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
        const up = ab.cross(ac).normalize().y;
        const color = up < Math.cos(Math.atan(EARTH_FROM)) ? EARTH : shade.lerpColors(GRASS, SLOPE_GRASS, Math.min(1, Math.sqrt(1 - up * up) * 2));
        positions.push(...a, ...b, ...c);
        for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
      };
      for (let column = left; column < Math.min(cells, left + per); column++) {
        for (let row = top; row < Math.min(cells, top + per); row++) {
          const [a, b, c, d] = [at(column, row), at(column, row + 1), at(column + 1, row), at(column + 1, row + 1)];
          triangle(a, b, c);
          triangle(c, b, d);
        }
      }
      if (!positions.length) continue;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      geometry.setAttribute("snow", new THREE.BufferAttribute(new Float32Array(positions.length / 3).fill(1), 1));
      geometry.setAttribute("lead", snowLead(geometry.attributes.position));
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow = true;
      surface.add(mesh);
      yield;
    }
  }
  return surface;
});

/**
 * 道や色むらの形を細かく割って、坂に沿わせる。geometry は、索引のない形をエリアの座標で渡す。
 * @param {THREE.BufferGeometry} geometry
 * @param {(x: number, z: number) => number} heightAt
 * @param {{ cell?: number, lift?: number }} [options] 粗く割る遠景は、坂の面に潜らないように lift を大きくする
 */
export function drape(geometry, heightAt, { cell = CELL, lift = LIFT } = {}) {
  const source = geometry.attributes.position;
  const positions = [];
  const lay = (p) => {
    const height = Math.max(0, heightAt(p.x, p.z));
    positions.push(p.x, p.y + height + (height ? lift : 0), p.z);
  };
  const split = (a, b, c) => {
    const [ab, bc, ca] = [a.distanceToSquared(b), b.distanceToSquared(c), c.distanceToSquared(a)];
    const longest = Math.max(ab, bc, ca);
    // 平らな所は細かく割らない。割ると、村の広い地面だけで何万もの三角形になる
    const flat = longest <= FLAT * FLAT && [a, b, c, middleOf(a, b), middleOf(b, c), middleOf(c, a)].every((p) => heightAt(p.x, p.z) <= 0);
    if (longest <= cell * cell || flat) {
      lay(a);
      lay(b);
      lay(c);
      return;
    }
    // いちばん長い辺から割ると、細長い三角形が増えにくい
    const [p, q, r] = longest === ab ? [a, b, c] : longest === bc ? [b, c, a] : [c, a, b];
    const middle = p.clone().add(q).multiplyScalar(0.5);
    split(p, middle, r);
    split(middle, q, r);
  };
  for (let i = 0; i < source.count; i += 3) {
    split(...[0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(source, i + k)));
  }
  const draped = new THREE.BufferGeometry();
  draped.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  draped.computeVertexNormals();
  return draped;
}

/** エリアの build が置いた物を、それぞれの足元の高さへ持ち上げる。敷いた地面は drape が受け持つ。 */
export function raise(detail, heightAt) {
  const matrix = new THREE.Matrix4();
  for (const object of detail.children) {
    if (object.userData.ground) continue;
    if (object.isInstancedMesh) {
      for (let i = 0; i < object.count; i++) {
        object.getMatrixAt(i, matrix);
        const e = matrix.elements;
        e[13] += Math.max(0, heightAt(e[12], e[14]));
        object.setMatrixAt(i, matrix);
      }
      continue;
    }
    let { x, z } = object.position;
    // 置き場所を形の側に持つ物は、形の真ん中を置き場所にする
    if (!x && !z && object.geometry) {
      object.geometry.computeBoundingSphere();
      ({ x, z } = object.geometry.boundingSphere.center);
    }
    object.position.y += Math.max(0, heightAt(x, z));
  }
}
