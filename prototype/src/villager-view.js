import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Character } from "./character.js";
import { applyPose, releasePose } from "./pose.js";
import { FLEE_SPEED, speechOf, VILLAGER_SPEED } from "./villagers.ts";
import { place, Sculpture } from "./style.js";
import { groundAt } from "./terrain.ts";

const BUBBLE_HEIGHT = 0.34;
// 手足の動きは1人ずつ重い。遠くでは小さくしか見えないので、間を空けて、まとめて進める
const DISTANT_METERS = 22;
const DISTANT_SECONDS = 1 / 20;

export function createBubble() {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 112;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false }));
  sprite.scale.set((BUBBLE_HEIGHT * canvas.width) / canvas.height, BUBBLE_HEIGHT, 1);
  sprite.visible = false;
  let shown;
  return {
    sprite,
    /** いま出している言葉。出していなければ null。 */
    get text() {
      return sprite.visible ? shown : null;
    },
    say(text) {
      sprite.visible = Boolean(text);
      if (!text || text === shown) return;
      shown = text;
      const c = canvas.getContext("2d");
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.font = "bold 44px system-ui, 'Hiragino Sans', 'Noto Sans JP', sans-serif";
      const width = Math.min(canvas.width - 8, c.measureText(text).width + 56);
      c.beginPath();
      c.roundRect((canvas.width - width) / 2, 6, width, canvas.height - 12, 44);
      c.fillStyle = "#fff";
      c.fill();
      c.lineWidth = 5;
      c.strokeStyle = "#444";
      c.stroke();
      c.fillStyle = "#333";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(text, canvas.width / 2, canvas.height / 2 + 2, canvas.width - 40);
      map.needsUpdate = true;
    },
  };
}

/** 同じ形の住人を見分けるための、つば付きの帽子。 */
function createCap(color, height) {
  const s = new Sculpture();
  s.add(new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), color);
  s.add(new THREE.CylinderGeometry(0.29, 0.29, 0.035, 18), color);
  s.add(new THREE.SphereGeometry(0.055, 8, 6), "#fffaf0", [0, 0.21, 0]);
  const group = new THREE.Group();
  place(s.geometry(), group, { y: height });
  return group;
}

/** 町の住人の見た目。動きは villagers.ts が決める。 */
export class VillagerView {
  constructor(state, { gltf, bubbleHeight = 1.42, voice, hat }, index, lines) {
    this.lines = lines;
    this.voice = voice;
    this.state = state;
    this.index = index;
    this.character = new Character("住人", { scene: clone(gltf.scene), animations: gltf.animations }, state.x, state.z);
    this.object = this.character.object;
    this.character.hideOffscreen();
    this.bubble = createBubble();
    this.bubble.sprite.position.y = bubbleHeight;
    this.object.add(this.bubble.sprite);
    if (hat) this.object.add(createCap(hat, bubbleHeight - 0.34));
  }

  /** viewer は、見る人のいる所。遠ければ、手足の動きを粗くする。 */
  update(dt, night, viewer) {
    const { x, z, heading, moving, scared, hurry, height, lift = 0, pace = VILLAGER_SPEED, asleep = false, pose, talking, greeting, cheer } = this.state;
    // ほかの遊びが姿を隠すことがあるので、寝起きが替わったときだけ触る
    if (asleep !== this.asleep) this.object.visible = !(this.asleep = asleep);
    this.object.position.set(x, groundAt(x, z) + lift + height, z);
    this.object.rotation.y = heading;
    this.character.speed = moving ? (scared || hurry ? FLEE_SPEED : pace) : 0;
    this.owed = (this.owed ?? 0) + dt;
    const distant = viewer && Math.hypot(x - viewer.x, z - viewer.z) > DISTANT_METERS;
    if (!distant || this.owed >= DISTANT_SECONDS - 1e-6) {
      this.character.animate(this.owed, moving);
      this.posing(this.owed, pose && !moving && !talking && !cheer && greeting <= 0 ? pose : null);
      this.owed = 0;
    }
    this.bubble.say(speechOf(this.state, this.index, this.lines, this.voice, night));
  }

  /** 出かけた先でのしぐさ。自分で付けた姿だけを戻し、あいずの返しの姿には触らない。 */
  posing(dt, pose) {
    if (pose) applyPose(this.character, pose, (this.time = (this.time ?? 0) + dt));
    else if (this.posed) releasePose(this.character);
    this.posed = Boolean(pose);
  }
}
