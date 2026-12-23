// 体に着る服と、頭まで覆う着ぐるみ。体の面を少し膨らませて生地にするので、4体の体つきに合わせた型を持たずに済む。
import * as THREE from "three";
import { addInk, place, Sculpture, toon } from "./style.js";

// モデル座標での大きさ。体と頭は、横と奥行きの比が違うだけの丸で、4体とも同じ
const TRUNK = { y: 0.3, x: 0.268, z: 0.235, h: 0.225 };
const HEAD = { y: 0.675, x: 0.418, z: 0.37, h: 0.325 };
/** 着ぐるみから顔を出す穴。眉、頬、口が入る大きさ。 */
const FACE = { y: 0.61, x: 0.335, h: 0.2 };
const PUFF = 0.014;
/** 眠り帽の、長さと周りの分け方。 */
const CAP = { along: 12, around: 11 };

const inFace = (x, y, z) => z > 0 && (x / FACE.x) ** 2 + ((y - FACE.y) / FACE.h) ** 2 < 1;

/** 丸の表面から out だけ浮かせた点。angle は前が0。 */
function onto(ball, angle, y, out) {
  const wide = Math.sqrt(Math.max(0, 1 - ((y - ball.y) / ball.h) ** 2));
  return [Math.sin(angle) * (ball.x * wide + out), y, Math.cos(angle) * (ball.z * wide + out)];
}

/** 縦横の升目から布を作る。at(u, v) は0〜1の位置から点を返す。 */
function cloth(at, columns = 28, rows = 8) {
  const points = [];
  const index = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= columns; c++) points.push(...at(c / columns, r / rows));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const i = r * (columns + 1) + c;
      index.push(i, i + 1, i + columns + 1, i + 1, i + columns + 2, i + columns + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const mix = THREE.MathUtils.lerp;
/** 丸に沿わせた、angle が from〜to、高さが low〜high の布。 */
const wrap = (ball, from, to, low, high, out, columns, rows) =>
  cloth((u, v) => onto(ball, mix(from, to, u), mix(low, high, v), typeof out === "function" ? out(u, v) : out), columns, rows);
const band = (ball, y, height, out, columns = 40, rows = 2) => wrap(ball, -Math.PI, Math.PI, y - height / 2, y + height / 2, out, columns, rows);

/** 丸の前に貼る、楕円の布。 */
const badge = (ball, y, wide, high, out) => cloth((u, v) => {
  const angle = u * Math.PI * 2;
  const x = Math.sin(angle) * wide * (1 - v);
  const up = y + Math.cos(angle) * high * (1 - v);
  const flat = 1 - (x / ball.x) ** 2 - ((up - ball.y) / ball.h) ** 2;
  return [-x, up, ball.z * Math.sqrt(Math.max(0, flat)) + out];
}, 28, 5);

/** 顔の穴の縁。体の面の切れ目はぎざぎざなので、これで隠す。 */
function faceRim(thickness = 0.032) {
  const points = Array.from({ length: 36 }, (_, i) => {
    const angle = (i / 36) * Math.PI * 2;
    const x = Math.cos(angle) * FACE.x;
    const y = FACE.y + Math.sin(angle) * FACE.h;
    return new THREE.Vector3(x, y, HEAD.z * Math.sqrt(Math.max(0, 1 - (x / HEAD.x) ** 2 - ((y - HEAD.y) / HEAD.h) ** 2)) + 0.01);
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 30, thickness, 4, true);
}

function starShape(radius, depth) {
  const shape = new THREE.Shape(Array.from({ length: 10 }, (_, i) => {
    const angle = (i / 10) * Math.PI * 2;
    const reach = i % 2 ? radius * 0.6 : radius;
    return new THREE.Vector2(Math.sin(angle) * reach, Math.cos(angle) * reach);
  }));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: radius * 0.06, bevelThickness: depth * 0.4, bevelSegments: 2 });
}

const ball = (radius) => new THREE.SphereGeometry(radius, 16, 12);
/** 着ぐるみの小さな飾り。4体が集まると描く量の上限に届くので、粗くする。 */
const bead = (radius) => new THREE.SphereGeometry(radius, 8, 6);
const BACK = Math.PI;

/** 腕の付け根から先へ向けた袖。side は左が1。 */
function sleeve(sculpture, side, color, trim) {
  const rotate = [0, 0, side * 0.72];
  sculpture.add(new THREE.CylinderGeometry(0.066, 0.092, 0.12, 20, 1, true), color, [side * 0.262, 0.335, 0.01], { rotate });
  sculpture.add(new THREE.CylinderGeometry(0.093, 0.095, 0.024, 20, 1, true), trim, [side * 0.309, 0.281, 0.01], { rotate });
}

/**
 * fabric は、体の面をそのまま膨らませて作る生地の色。無ければ、部品だけの服。
 * sew は、骨ごとの部品（モデル座標）を足す。
 */
const DESIGNS = {
  cape: {
    sew({ Body }) {
      // すそを広げて、しっぽを中に入れる
      const drape = (out) => (u, v) => out + (1 - v) ** 1.3 * (0.19 + 0.014 * Math.cos(u * Math.PI * 14));
      Body.add(wrap(TRUNK, BACK - 1.45, BACK + 1.45, 0.13, 0.485, drape(0.03), 56, 10), "#c23b52");
      Body.add(wrap(TRUNK, BACK - 1.45, BACK + 1.45, 0.13, 0.155, (u, v) => drape(0.034)(u, v * 0.07), 56, 1), "#f4d27a");
      Body.add(band(TRUNK, 0.47, 0.04, 0.03), "#f4d27a");
      Body.add(ball(0.03), "#f4d27a", [0, 0.462, 0.215]);
    },
  },
  apron: {
    sew({ Body }) {
      Body.add(wrap(TRUNK, -0.95, 0.95, 0.13, 0.32, (u, v) => 0.018 + (1 - v) * 0.03, 24, 6), "#fff6e6");
      Body.add(wrap(TRUNK, -0.6, 0.6, 0.31, 0.45, 0.02, 18, 5), "#fff6e6");
      Body.add(wrap(TRUNK, -0.95, 0.95, 0.12, 0.15, (u) => 0.05 + 0.01 * Math.cos(u * Math.PI * 22), 60, 1), "#f08a7a");
      Body.add(band(TRUNK, 0.32, 0.03, 0.022), "#f08a7a");
      Body.add(wrap(TRUNK, -0.34, 0.34, 0.2, 0.28, (u, v) => 0.044 - v * 0.012, 10, 3), "#f8c1a4");
      for (const side of [-1, 1]) Body.add(ball(0.05), "#f08a7a", [side * 0.05, 0.34, -0.265], { scale: [1.1, 0.75, 0.45], rotate: [0, 0, side * 0.35] });
    },
  },
  happi: {
    sew({ Body, ArmL, ArmR }) {
      const open = 0.26;
      const flare = (extra) => (u, v) => 0.02 + extra + (1 - v) * 0.03;
      Body.add(wrap(TRUNK, open, Math.PI * 2 - open, 0.15, 0.48, flare(0), 48, 8), "#2b5fa8");
      Body.add(wrap(TRUNK, open, Math.PI * 2 - open, 0.15, 0.19, (u, v) => 0.054 - v * 0.004, 48, 1), "#ffffff");
      for (const side of [-1, 1]) Body.add(wrap(TRUNK, side * open - 0.1, side * open + 0.1, 0.15, 0.49, flare(0.006), 4, 8), "#e2483d");
      Body.add(starShape(0.075, 0.012), "#ffffff", [0, 0.345, -0.262], { rotate: [0, Math.PI, 0] });
      sleeve(ArmL, 1, "#2b5fa8", "#ffffff");
      sleeve(ArmR, -1, "#2b5fa8", "#ffffff");
    },
  },
  dino: {
    fabric: "#7cc47a",
    sew({ Body, Head }) {
      Head.add(faceRim(), "#5da65d");
      Body.add(badge(TRUNK, 0.27, 0.17, 0.16, PUFF + 0.008), "#fdf0c2");
      // 頭のてっぺんから背中へ、とげを並べる
      for (let i = 0; i < 5; i++) {
        const lean = i * 0.42;
        const out = 1.03;
        Head.add(new THREE.ConeGeometry(0.1 - i * 0.008, 0.2 - i * 0.012, 4), "#f29a4a",
          [0, HEAD.y + Math.cos(lean) * HEAD.h * out + 0.03 * Math.cos(lean), -Math.sin(lean) * HEAD.z * out - 0.03 * Math.sin(lean)],
          { rotate: [-lean, 0, 0], scale: [0.5, 1, 1] });
      }
      Body.add(new THREE.ConeGeometry(0.06, 0.12, 4), "#f29a4a", [0, 0.37, -0.26], { rotate: [-1.3, 0, 0], scale: [0.5, 1, 1] });
      for (const side of [-1, 1]) Head.add(bead(0.022), "#4b8f4e", [side * 0.07, 0.9, 0.285], { scale: [1, 0.7, 0.6] });
    },
  },
  star: {
    fabric: "#ffd45e",
    sew({ Body, Head }) {
      Head.add(faceRim(), "#f6b73c");
      // 顔が真ん中に来る大きな星を、頭の後ろに背負う
      Head.add(starShape(0.6, 0.07), "#ffd45e", [0, 0.69, -0.14]);
      Body.add(starShape(0.085, 0.014), "#ffffff", [0, 0.29, 0.248]);
    },
  },
  pajama: {
    fabric: "#a9d8e8",
    sew({ Body, Head }) {
      Head.add(faceRim(), "#ffffff");
      for (const y of [0.17, 0.26, 0.35, 0.43]) Body.add(band(TRUNK, y, 0.026, PUFF + 0.006, 24, 1), "#ffffff");
      for (const y of [0.215, 0.305, 0.39]) Body.add(bead(0.017), "#f3a6b8", [0, y, onto(TRUNK, 0, y, PUFF + 0.012)[2]]);
      // 眠り帽。先は横へ垂らす
      Head.add(band(HEAD, 0.905, 0.05, 0.042, 32, 1), "#ffffff");
      const hang = new THREE.CatmullRomCurve3([[0, 0.93, -0.02], [0.03, 1.08, -0.04], [0.2, 1.17, -0.06], [0.37, 1.06, -0.06]].map((p) => new THREE.Vector3(...p)));
      const cap = new THREE.TubeGeometry(hang, CAP.along, 1, CAP.around);
      const { position } = cap.attributes;
      const at = new THREE.Vector3();
      const middle = new THREE.Vector3();
      for (let i = 0; i < position.count; i++) {
        const t = Math.floor(i / (CAP.around + 1)) / CAP.along;
        hang.getPointAt(t, middle);
        at.fromBufferAttribute(position, i).sub(middle).multiplyScalar(mix(0.27, 0.035, t ** 0.7)).add(middle);
        position.setXYZ(i, at.x, at.y, at.z);
      }
      cap.computeVertexNormals();
      Head.add(cap, "#6fb6d2");
      Head.add(bead(0.06), "#ffffff", [0.385, 1.02, -0.06]);
    },
  },
};

/** 着ぐるみは頭も覆うので、帽子と一緒には見せない。 */
export const coversHead = (id) => Boolean(DESIGNS[id]?.fabric);

/** 動き出す前の体を測っておき、服を着せ替える。 */
export class Wardrobe {
  /** object はキャラの根。姿勢が初めのままで、行列が計算済みのときに作る。 */
  constructor(object) {
    this.worn = [];
    this.meshes = [];
    object.traverse((o) => o.isSkinnedMesh && this.meshes.push(o));
    this.body = this.meshes[0];
    // 計算のテストは、面のない体で動きだけを確かめる
    if (!this.body) return;
    this.naked = this.body.geometry;
    this.fromModel = new Map(this.body.skeleton.bones.map((bone) =>
      [bone.name, bone.matrixWorld.clone().invert().multiply(object.matrixWorld)]));
    this.measured = null;
  }

  /** 頂点ごとの、モデル座標での位置と、動かす骨。 */
  measure() {
    if (this.measured) return this.measured;
    const { body, naked } = this;
    const { position, skinIndex, skinWeight } = naked.attributes;
    const { bones, boneInverses } = body.skeleton;
    // 着せるときには体が動いているので、今の姿勢ではなく、初めの姿勢の行列から求める
    const toModel = bones.map((bone, i) => this.fromModel.get(bone.name).clone().invert().multiply(boneInverses[i]).multiply(body.bindMatrix));
    const points = [];
    const owners = [];
    const point = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      const weights = [0, 1, 2, 3].map((k) => skinWeight.getComponent(i, k));
      const owner = skinIndex.getComponent(i, weights.indexOf(Math.max(...weights)));
      points.push(point.fromBufferAttribute(position, i).applyMatrix4(toModel[owner]).clone());
      owners.push(bones[owner].name);
    }
    return (this.measured = { points, owners, scale: toModel[0].getMaxScaleOnAxis() });
  }

  wear(id) {
    if (!this.body) return;
    this.takeOff();
    if (!id) return;
    const { fabric, sew } = DESIGNS[id];
    if (fabric) this.cover(fabric);
    const parts = Object.fromEntries([...this.fromModel.keys()].map((name) => [name, new Sculpture()]));
    sew(parts);
    for (const bone of this.body.skeleton.bones) {
      const sculpture = parts[bone.name];
      if (!sculpture?.parts.length) continue;
      const group = new THREE.Group();
      const mesh = place(sculpture.geometry(), group);
      mesh.material.side = THREE.DoubleSide;
      // 生地に貼り付いた飾りは、影の形を変えない
      if (fabric && bone.name === "Body") mesh.castShadow = false;
      group.matrixAutoUpdate = false;
      group.matrix.copy(this.fromModel.get(bone.name));
      bone.add(group);
      this.worn.push(group);
    }
  }

  /** 顔を残して生地で覆う。隠れた体は描かず、突き抜けと、描く量の増加を防ぐ。 */
  cover(color) {
    const { body, naked } = this;
    const { points, owners, scale } = this.measure();
    const covered = points.map(({ x, y, z }, i) => owners[i] !== "Head" || !inFace(x, y, z));
    const { array } = naked.index;
    const cloth = [];
    const skin = [];
    for (let i = 0; i < array.length; i += 3) {
      const corners = [array[i], array[i + 1], array[i + 2]];
      (corners.every((c) => covered[c]) ? cloth : skin).push(...corners);
    }
    const { position, normal } = naked.attributes;
    const puffed = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      ["x", "y", "z"].forEach((axis, k) => {
        const get = `get${axis.toUpperCase()}`;
        puffed[i * 3 + k] = position[get](i) + (normal[get](i) * PUFF) / scale;
      });
    }
    const suit = naked.clone();
    suit.setAttribute("position", new THREE.BufferAttribute(puffed, 3));
    suit.setIndex(cloth);
    const mesh = new THREE.SkinnedMesh(suit, toon(color));
    mesh.bind(body.skeleton, body.bindMatrix);
    mesh.position.copy(body.position);
    mesh.quaternion.copy(body.quaternion);
    mesh.scale.copy(body.scale);
    mesh.castShadow = true;
    // 顔の影を省くので、裏の面だけで影を作ると、後ろからの光が顔の穴を抜ける
    mesh.material.shadowSide = THREE.DoubleSide;
    body.castShadow = false;
    mesh.frustumCulled = false;
    const before = new Set(body.parent.children);
    body.parent.add(mesh);
    addInk(mesh);
    this.worn.push(...body.parent.children.filter((child) => !before.has(child)));
    const face = naked.clone();
    face.setIndex(skin);
    this.meshes.forEach((o) => (o.geometry = face));
  }

  takeOff() {
    for (const part of this.worn) {
      part.removeFromParent();
      part.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
    }
    this.worn = [];
    this.body.castShadow = true;
    if (this.body.geometry !== this.naked) this.body.geometry.dispose();
    this.meshes.forEach((o) => (o.geometry = this.naked));
  }
}
