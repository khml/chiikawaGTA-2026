import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Character } from "./character.js";
import { VILLAGER_SPEED } from "./villagers.js";

const LINES = [
  "こんにちは！", "おみせは水色のやねだよ", "王冠、かぶってみたいなあ",
  "車に気をつけてね", "おなかすいたね", "黄色い光に入ってみた？",
];
const GREETING = "やあ！";
const BUBBLE_HEIGHT = 0.34;

function createBubble() {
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

/** 町の住人の見た目。動きは villagers.js が決める。 */
export class VillagerView {
  constructor(state, gltf, index) {
    this.state = state;
    this.index = index;
    this.character = new Character("住人", { scene: clone(gltf.scene), animations: gltf.animations }, state.x, state.z);
    this.object = this.character.object;
    this.bubble = createBubble();
    this.bubble.sprite.position.y = 1.42;
    this.object.add(this.bubble.sprite);
  }

  update(dt) {
    const { x, z, heading, moving, talking, talks, greeting, height, dodging } = this.state;
    this.object.position.set(x, height, z);
    this.object.rotation.y = heading;
    this.character.speed = moving ? VILLAGER_SPEED : 0;
    this.character.animate(dt, moving);
    this.bubble.say(dodging ? "わっ！" : talking ? LINES[(this.index + talks) % LINES.length] : greeting > 0 ? GREETING : null);
  }
}
