import * as THREE from "three";
import { signTexture } from "./style.js";
import { groundAt } from "./terrain.ts";

const BEAM_HEIGHT = 7;

function beam(color) {
  const group = new THREE.Group();
  const light = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false,
  });
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, BEAM_HEIGHT, 32, 1, true), light);
  column.position.y = BEAM_HEIGHT / 2;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 1.05, 40), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  group.add(column, ring);
  return group;
}

function weed() {
  const group = new THREE.Group();
  const leaf = new THREE.MeshStandardMaterial({ color: "#2f8f3a", roughness: 0.9 });
  for (let i = 0; i < 6; i++) {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.5, 6), leaf);
    const angle = (i / 6) * Math.PI * 2;
    blade.position.set(Math.cos(angle) * 0.1, 0.24, Math.sin(angle) * 0.1);
    blade.rotation.set(Math.sin(angle) * 0.45, 0, -Math.cos(angle) * 0.45);
    blade.castShadow = true;
    group.add(blade);
  }
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.38, 28), new THREE.MeshBasicMaterial({ color: "#fff27a", side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  group.add(ring);
  return group;
}

/** 旗めぐりの旗。遠くからも見つけられるように、光の柱に立てる。 */
function tourflag() {
  const group = beam(TARGET_COLOR);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2, 8), new THREE.MeshStandardMaterial({ color: "#8a6242" }));
  pole.position.y = 1;
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.04), new THREE.MeshStandardMaterial({ color: "#f08a62" }));
  cloth.position.set(0.38, 1.75, 0);
  group.add(pole, cloth);
  return group;
}

/** 落ちている本。 */
function book() {
  const group = new THREE.Group();
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.1, 0.32), new THREE.MeshStandardMaterial({ color: "#5d8fd0" }));
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.06, 0.34), new THREE.MeshStandardMaterial({ color: "#fffaf0" }));
  cover.position.y = pages.position.y = 0.09;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.34, 0.42, 28), new THREE.MeshBasicMaterial({ color: "#fff27a", side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  group.add(cover, pages, ring);
  return group;
}

/** 宙に浮かぶわたげ。浮いて取る物と分かるように、頭より上に置く。 */
function fluff() {
  const group = new THREE.Group();
  const soft = new THREE.MeshStandardMaterial({ color: "#fffdf6", roughness: 1 });
  [[0, 1.85, 0, 0.17], [0.16, 1.75, 0.05, 0.1], [-0.15, 1.78, -0.04, 0.11], [0.02, 2.01, 0.02, 0.09]].forEach(([x, y, z, r]) => {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), soft);
    puff.position.set(x, y, z);
    group.add(puff);
  });
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.34, 0.44, 28), new THREE.MeshBasicMaterial({ color: "#7fc7d9", side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  group.add(ring);
  return group;
}

export const SHOP_COLOR = "#2fb8c9";
export const START_COLOR = "#ffc93c";
export const TARGET_COLOR = "#ff5c8a";
/** 掲示板で選んだ依頼の始まる場所。黄色の開始の光と見分ける。 */
export const PICK_COLOR = "#8a5cf6";

/** ミッションの目的地を町に表示する。 */
export class Markers {
  /** shapes は、目的地に置く物を作る関数の表。stage か場所の kind で選ぶ。 */
  constructor(scene, shapes) {
    this.scene = scene;
    this.shapes = { weed, book, tourflag, fluff, picked: () => beam(PICK_COLOR), ...shapes };
    this.shown = new Map();
  }

  update(board, time) {
    const { targets } = board;
    for (const [target, object] of this.shown) {
      if (targets.includes(target)) continue;
      this.scene.remove(object);
      object.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
      this.shown.delete(target);
    }
    for (const target of targets) {
      if (this.shown.has(target)) continue;
      const shape = this.shapes[target.kind ?? board.stage?.kind];
      const object = shape?.(target) ?? beam(board.active ? TARGET_COLOR : START_COLOR);
      // 目的地の輪と光の柱は、夜も同じ明るさで見つけられるようにする
      object.traverse((o) => o.material?.isMeshBasicMaterial && (o.material.userData.glow = true));
      object.position.set(target.x, groundAt(target.x, target.z), target.z);
      this.scene.add(object);
      this.shown.set(target, object);
    }
    const pulse = 1 + Math.sin(time * 4) * 0.06;
    for (const [{ x, z }, object] of this.shown) {
      // 目的地が動く遊びもある
      object.position.set(x, groundAt(x, z), z);
      object.scale.set(pulse, 1, pulse);
    }
  }
}

/** お店の目印。看板と、買い物ができる場所の輪。 */
export function createShopfront({ x, z }) {
  const shop = new THREE.Group();
  shop.position.set(x, groundAt(x, z), z);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.95, 40), new THREE.MeshBasicMaterial({ color: SHOP_COLOR, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  shop.add(ring);

  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.47), new THREE.MeshBasicMaterial({ map: signTexture("おみせ") }));
  // 店は-Z側を向いている
  sign.rotation.y = Math.PI;
  sign.position.set(0, 2.72, 1.2);
  shop.add(sign);
  // お店の看板と輪は、夜の目印になる
  ring.material.userData.glow = sign.material.userData.glow = true;
  return shop;
}

/** 依頼の掲示板。spot は読む場所。板を南向きにして北に立てるのは、ふだんの視点で読む人を隠さないため。 */
export function createNoticeBoard({ x, z, back }) {
  const board = new THREE.Group();
  board.position.set(x, groundAt(x, z), z);
  const wood = new THREE.MeshStandardMaterial({ color: "#8a6242", roughness: 0.9 });
  const add = (geometry, material, px, py, pz) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(px, py, pz);
    mesh.castShadow = true;
    board.add(mesh);
    return mesh;
  };
  for (const side of [-0.68, 0.68]) add(new THREE.BoxGeometry(0.12, 1.7, 0.12), wood, side, 0.85, back);
  add(new THREE.BoxGeometry(1.5, 0.95, 0.08), new THREE.MeshStandardMaterial({ color: "#d9b074", roughness: 1 }), 0, 1.15, back);
  const paper = new THREE.MeshStandardMaterial({ color: "#fffaf0", roughness: 1 });
  [[-0.45, 1.3], [0, 1.22], [0.45, 1.32], [-0.22, 0.9], [0.27, 0.94]].forEach(([px, py], i) => {
    add(new THREE.BoxGeometry(0.34, 0.28, 0.02), paper, px, py, back + 0.05).rotation.z = ((i % 3) - 1) * 0.12;
  });
  const sign = add(new THREE.PlaneGeometry(1.5, 0.42), new THREE.MeshBasicMaterial({ map: signTexture("けいじばん") }), 0, 1.86, back + 0.06);
  const ring = add(new THREE.RingGeometry(0.55, 0.7, 36), new THREE.MeshBasicMaterial({ color: PICK_COLOR, side: THREE.DoubleSide }), 0, 0.03, 0);
  ring.rotation.x = -Math.PI / 2;
  ring.material.userData.glow = sign.material.userData.glow = true;
  return board;
}

/** 運んでいる荷物。 */
export function createParcel() {
  const parcel = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.28, 0.34), new THREE.MeshStandardMaterial({ color: "#d9a066", roughness: 0.9 }));
  const ribbon = new THREE.MeshStandardMaterial({ color: "#ff5c8a", roughness: 0.6 });
  box.castShadow = true;
  parcel.add(
    box,
    new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.29, 0.06), ribbon),
    new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.29, 0.36), ribbon),
  );
  parcel.visible = false;
  return parcel;
}
