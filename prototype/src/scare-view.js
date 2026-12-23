// 肝だめしの見た目。見回りと床の明かり、お宝、隠れる茂みを、依頼の間だけ出す。動きは areas/forest/scare.js が決める。
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Character } from "./character.js";
import { SIGHT, SIGHT_HALF } from "./areas/forest/scare.js";
import { glowDisc } from "./props/night.js";
import { toon } from "./style.js";
import { createBubble } from "./villager-view.js";

const CALM = "#ffd45c";
const ALERT = "#ff7a6b";
// お宝を頭の上に掲げる高さ
const HELD = 0.16;

/** 光に反応しない、夜も同じ色の面。 */
const bright = (color, options) => {
  const material = new THREE.MeshBasicMaterial({ color, ...options });
  material.userData.glow = true;
  return material;
};

/** 床の明かり。見つかる範囲と同じ値の扇形で、縁の線で境目を見せる。 */
function createLight() {
  // 円の形は+Xから測るので、寝かせたあとの正面(+Z)は -90度
  const from = -Math.PI / 2 - SIGHT_HALF;
  const flat = (geometry, opacity) => {
    const material = bright(CALM, { transparent: true, opacity, depthWrite: false, fog: false });
    return new THREE.Mesh(geometry.rotateX(-Math.PI / 2), material);
  };
  const light = new THREE.Group();
  light.add(
    flat(new THREE.CircleGeometry(SIGHT, 20, from, SIGHT_HALF * 2), 0.45),
    flat(new THREE.RingGeometry(SIGHT - 0.12, SIGHT, 20, 1, from, SIGHT_HALF * 2), 0.9),
  );
  light.position.y = 0.05;
  return light;
}

/** 見回りが前に提げる提灯。 */
function createLantern() {
  const lantern = new THREE.Group();
  const paper = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), bright("#ffe08a"));
  paper.scale.y = 1.25;
  const cap = new THREE.CylinderGeometry(0.08, 0.08, 0.05, 8);
  for (const y of [-0.18, 0.18]) {
    const lid = new THREE.Mesh(cap, toon("#8a5a3c"));
    lid.position.y = y;
    lantern.add(lid);
  }
  lantern.add(paper);
  lantern.position.set(0.42, 0.55, 0.3);
  return lantern;
}

function createTreasure() {
  const treasure = new THREE.Group();
  const gold = toon({ color: "#f2bc3a", emissive: "#f2bc3a", emissiveIntensity: 0.55 });
  const trim = toon({ color: "#a8643c", emissive: "#a8643c", emissiveIntensity: 0.35 });
  const part = (geometry, material, y, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(0, y, z);
    treasure.add(mesh);
  };
  part(new THREE.BoxGeometry(0.5, 0.26, 0.34), gold, 0.13);
  part(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), gold, 0.26);
  part(new THREE.BoxGeometry(0.09, 0.45, 0.36), trim, 0.21);
  part(new THREE.SphereGeometry(0.055, 8, 6), bright("#fff7c2"), 0.26, 0.19);
  const halo = glowDisc(0.9, 0.9, "#7a5c18");
  halo.position.y = 0.04;
  treasure.add(halo);
  return Object.assign(treasure, { halo });
}

function createBushes(spots) {
  const leaf = new THREE.SphereGeometry(1, 9, 6);
  // 夜の草地に沈まないよう、少し明るくする
  const colors = ["#6fae58", "#86c268"].map((color) => toon({ color, emissive: color, emissiveIntensity: 0.18 }));
  const bushes = new THREE.Group();
  for (const { x, z, r } of spots) {
    [[0, 0, 1], [-0.75, 0.2, 0.7], [0.7, -0.15, 0.75]].forEach(([dx, dz, size], i) => {
      const puff = new THREE.Mesh(leaf, colors[i ? 1 : 0]);
      puff.scale.set(r * size * 0.8, r * size * 0.75, r * size * 0.8);
      puff.position.set(x + dx * r, r * size * 0.45, z + dz * r);
      puff.castShadow = true;
      bushes.add(puff);
    });
  }
  return bushes;
}

class GuardView {
  constructor(gltf) {
    this.body = new Character("見回り", { scene: clone(gltf.scene), animations: gltf.animations }, 0, 0);
    this.light = createLight();
    this.bubble = createBubble();
    this.bubble.sprite.position.y = 1.4;
    this.body.object.add(this.light, createLantern(), this.bubble.sprite);
  }

  update(dt, { x, z, heading, state, wait }) {
    const { object } = this.body;
    object.position.set(x, 0, z);
    object.rotation.y = heading;
    // 明かりを消している間は、見つからない
    this.light.visible = state !== "rest";
    const alert = state === "notice" || state === "chase";
    /** @type {THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]} */ (this.light.children).forEach(({ material }) => material.color.set(alert ? ALERT : CALM));
    this.bubble.say(state === "notice" ? "！" : state === "chase" ? "まてまて〜" : state === "rest" ? "ふう…" : null);
    const walking = state === "chase" || state === "back" || (state === "patrol" && wait <= 0);
    this.body.speed = state === "chase" ? 2 : walking ? 0.8 : 0;
    this.body.animate(dt, walking);
  }
}

export class ScareView {
  /** models は相手の姿（hunt-view.js が読み込んだもの）。 */
  constructor(scene, models) {
    this.scene = scene;
    this.models = models;
    this.guards = [];
    /** 見回りの依頼で作る、キャラの頭の上の「しーっ」。 */
    this.quiet = null;
    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);
  }

  /** play は受けている依頼の遊び。見回り（guards）のいない遊びなら何も出さない。top はキャラの頭の高さ。 */
  update(dt, play, hero, top, night) {
    this.root.visible = Boolean(play?.guards);
    this.quiet?.say(null);
    if (!play?.guards) return;
    if (!this.treasure) this.build(play);
    if (play.returnTo) {
      hero.position.set(play.returnTo.x, 0, play.returnTo.z);
      play.returnTo = null;
    }
    play.guards.forEach((guard, i) => {
      this.guards[i].body.setNight(night);
      this.guards[i].update(dt, guard);
    });
    const [target] = play.targets;
    const { position } = hero;
    if (play.carrying) this.treasure.position.set(position.x, position.y + top + HELD, position.z);
    else this.treasure.position.set(target.x, 0, target.z);
    this.treasure.halo.visible = !play.carrying;
    // 掲げたお宝に重ならない高さにする
    this.quiet.sprite.position.y = top + (play.carrying ? 1 : 0.55);
    hero.object.add(this.quiet.sprite);
    this.quiet.say(play.hidden ? "しーっ" : null);
  }

  build(play) {
    this.guards = play.guards.map(({ look }) => new GuardView(this.models[look]));
    this.treasure = createTreasure();
    this.quiet = createBubble();
    this.root.add(...this.guards.map((view) => view.body.object), this.treasure, createBushes(play.hideouts));
  }
}
