// 討伐の見た目。相手と、4体が持つさすまたを、依頼の間だけ出す。動きは areas/field/hunting.js が決める。
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Character } from "./character.js";
import { FLEE_SECONDS, POKE_SECONDS } from "./areas/field/hunting.js";
import { buildPiece } from "./props/furniture.js";
import { toon } from "./style.js";
import { createBubble } from "./villager-view.js";
import fork from "../../assets/models/item_fork.glb";
import chimera from "../../assets/models/creature_chimera.glb";
import snout from "../../assets/models/creature_snout.glb";
import stripes from "../../assets/models/creature_stripes.glb";

const FOES = { snout, stripes, chimera };
// 元のモデルは、車の2倍には少し小さい
const CHIMERA_SCALE = 1.3;
// 鼻先の場所と、のびきったときの長さ
const TIP = { y: 0.45, z: 0.85 };
const NOSE = 1.15;

/** のびた鼻。モデルの鼻は骨が無く曲げられないので、先へ継ぎ足す。 */
function createNose() {
  const nose = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1, 10).rotateX(Math.PI / 2).translate(0, 0, 0.5), toon("#7a965c"));
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), toon("#e8c278"));
  nose.add(tube, ball);
  nose.position.set(0, TIP.y, TIP.z);
  return Object.assign(nose, {
    stretch(length) {
      nose.visible = length > 0.01;
      tube.scale.z = ball.position.z = Math.max(0.01, length);
    },
  });
}

class FoeView {
  constructor(foe, gltf, scene) {
    this.body = new Character("相手", { scene: clone(gltf.scene), animations: gltf.animations }, foe.x, foe.z);
    this.object = this.body.object;
    this.object.rotation.order = "YXZ";
    this.bubble = createBubble();
    this.scale = foe.look === "chimera" ? CHIMERA_SCALE : 1;
    this.bubble.sprite.position.y = foe.look === "chimera" ? 2.95 : 1.35;
    this.object.add(this.bubble.sprite);
    if (foe.look === "snout") this.object.add((this.nose = createNose()));
    scene.add(this.object);
  }

  update(dt, { look, x, z, heading, state, age, height }) {
    const { object, body } = this;
    const fleeing = state === "flee";
    const walking = fleeing || (state === "ready" && look === "snout") || state === "run";
    // 森へ逃げる途中の木や垣根は、跳ねて越える
    object.position.set(x, fleeing ? Math.abs(Math.sin(age * 9)) * 0.8 : height, z);
    object.rotation.y = heading + (state === "dizzy" ? age * 7 : 0);
    object.rotation.x = ["aim", "appear"].includes(state) ? -0.3 * Math.min(1, age * 4) : state === "hurt" ? -0.35 : 0;
    const panting = state === "tired" ? 0.9 + Math.sin(age * 7) * 0.05 : 1;
    const squash = look === "stripes" && state === "ready" ? 1 - 0.3 * Math.min(1, age * 2) : panting;
    // いきなり消えると、追い払ったのか分からない
    const size = fleeing ? Math.min(1, (FLEE_SECONDS - age) * 2.5) * this.scale : this.scale;
    object.scale.set(size * (2 - squash), size * squash, size * (2 - squash));
    this.nose?.stretch(state === "strike" ? NOSE * Math.sin(Math.min(1, age / 0.35) * Math.PI) ** 0.5 : 0);
    this.bubble.say(state === "aim" ? "！" : state === "appear" ? "がおー！" : state === "tired" ? "ふう、ふう…" : state === "dizzy" ? "くるくる…" : fleeing ? "ひゃ〜！" : null);
    body.speed = state === "run" ? 4 : fleeing ? 1.8 : walking ? 0.6 : 0;
    body.animate(dt, walking);
  }

  remove() {
    this.object.removeFromParent();
    this.object.traverse((o) => o.isSprite && (o.material.map.dispose(), o.material.dispose()));
  }
}

export class HuntView {
  constructor(scene, characters, listener, tool, models) {
    this.scene = scene;
    this.characters = characters;
    this.listener = listener;
    this.shown = new Map();
    this.models = Object.fromEntries(Object.keys(FOES).map((name, i) => [name, models[i]]));
    this.forks = characters.map(({ object }) => {
      const held = clone(tool.scene);
      held.traverse((/** @type {THREE.Mesh<any, any>} */ o) =>
        o.isMesh && (o.material = toon({ map: o.material.map }), o.castShadow = true, o.frustumCulled = false));
      held.visible = false;
      object.add(held);
      return held;
    });
  }

  /** listener は音の受け手。 */
  static async load(load, scene, characters, listener) {
    const [tool, ...models] = await Promise.all([fork, ...Object.values(FOES)].map(load));
    return new HuntView(scene, characters, listener, tool, models);
  }

  /** play は受けている依頼の遊び。相手（foes）のいない遊びなら何も出さない。friends は一緒に来ている仲間。 */
  update(dt, play, hero, friends, night) {
    const foes = play?.foes ?? [];
    for (const [foe, view] of this.shown) {
      if (foes.includes(foe)) continue;
      view.remove();
      this.shown.delete(foe);
    }
    for (const foe of foes) {
      if (!this.shown.has(foe)) this.shown.set(foe, new FoeView(foe, this.models[foe.look], this.scene));
      const view = this.shown.get(foe);
      view.body.setNight(night);
      view.update(dt, foe);
    }
    this.showNut(play?.nut);
    this.forks.forEach((held) => (held.visible = false));
    if (!play?.foes) return;
    if (play.fall !== null) {
      hero.tumble(play.fall);
      play.fall = null;
    }
    this.hold(hero, play);
    friends.forEach((friend, i) => play.friends[i] && this.hold(friend, play.friends[i]));
    for (const { name, at } of play.heard.splice(0)) this.listener.emit(name, { at });
  }

  /** 置いていった木の実。受け取る場面があるときにだけ作る。 */
  showNut(at) {
    if (!at && !this.nut) return;
    if (!this.nut) {
      this.nut = new THREE.Group();
      buildPiece("acorn", this.nut);
      this.scene.add(this.nut);
    }
    this.nut.visible = Boolean(at);
    if (at) this.nut.position.set(at.x, 0, at.z);
  }

  hold(character, { poked, aim }) {
    const held = this.forks[this.characters.indexOf(character)];
    held.visible = !character.riding;
    const thrust = poked < POKE_SECONDS ? Math.sin((poked / POKE_SECONDS) * Math.PI) : 0;
    // 腰の高さで前へ向け、つつくときは水平に突き出す
    held.position.set(-0.36, 0.3, -0.15 + thrust * 0.6);
    held.rotation.x = 0.55 + thrust * 0.95;
    if (thrust && aim !== null && !(character.tumbling > 0)) character.object.rotation.y = aim;
  }
}
