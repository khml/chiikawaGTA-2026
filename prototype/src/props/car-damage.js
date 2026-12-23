// 車の傷みの見た目。buildModel の車なら、運転する車にも町の車にも付けられる。
import * as THREE from "three";
import { toon } from "../style.js";

const SMOKE_INTERVAL = 0.12;
// 見えない遠くの煙が、粒の上限を使い切らないようにする
const SMOKE_RANGE = 40;
const DENT_SHADE = 0.78;
const DENT_SHAPE = new THREE.SphereGeometry(1, 8, 6);
const dentMaterials = new Map();

function dentMaterial(color) {
  const key = color.getHex();
  if (!dentMaterials.has(key)) dentMaterials.set(key, toon({ color: color.clone().multiplyScalar(DENT_SHADE) }));
  return dentMaterials.get(key);
}
// 3段階目は白、傷みきると黒っぽい煙
const SMOKE = {
  3: { colors: ["#ffffff", "#ece7df"], size: 0.11 },
  4: { colors: ["#4a4540", "#6d655e"], size: 0.14 },
};
// ボンネットの中心。車から見た [左, 上, 前]
const HOOD = [0, 0.82, 1];
// へこみ跡の [左, 上, 前, 幅, 高さ, 奥行き]。運転中は後ろから見るので、後ろと横にも置く
const DENTS = [
  [-0.3, 0.76, 0.95, 0.3, 0.03, 0.22],
  [0.82, 0.45, -0.5, 0.03, 0.14, 0.34],
  [-0.82, 0.42, 0.35, 0.03, 0.13, 0.3],
  [0.38, 0.72, -1.29, 0.24, 0.11, 0.03],
  [-0.42, 0.45, -1.36, 0.2, 0.1, 0.03],
];

export class DamageLook {
  /** model は { car, hood, bumpers: [前, 後ろ], lamp }。車体の外の灯り（headlight の名前）も一緒に消す。 */
  constructor(model) {
    this.dents = [];
    this.mount(model);
  }

  /** 車が組み直されたら、跡と傾ける部品を新しい車体に付け直す。 */
  mount(model) {
    this.dents.forEach((dent) => dent.removeFromParent());
    this.model = model;
    this.stage = 0;
    this.sinceSmoke = 0;
    this.dents = DENTS.map(([x, y, z, w, h, d]) => {
      const dent = new THREE.Mesh(DENT_SHAPE);
      dent.position.set(x, y, z);
      dent.scale.set(w, h, d);
      dent.visible = false;
      model.car.add(dent);
      return dent;
    });
    this.lit = model.lamp.material;
    this.unlit = toon({ color: "#b3aba0" });
    this.rest = [model.hood, ...model.bumpers].map((part) => ({ part, y: part.position.y }));
  }

  show(stage) {
    this.stage = stage;
    this.color = this.model.body.color.getHex();
    const { hood, bumpers: [front, rear], lamp, car } = this.model;
    for (const { part, y } of this.rest) {
      part.position.y = y;
      part.rotation.set(0, 0, 0);
    }
    // 車の色は買い物で変わるので、へこむたびに今の色から選ぶ
    const material = dentMaterial(this.model.body.color);
    this.dents.forEach((dent) => Object.assign(dent, { visible: stage >= 1, material }));
    if (stage >= 1) {
      hood.rotation.set(0.1, 0, 0.07);
      front.rotation.z = 0.14;
      rear.rotation.z = -0.14;
    }
    front.visible = stage < 2;
    if (stage >= 2) {
      // 後ろは片側だけ外れて垂れる。両方消すと、後ろから見て外れたと分からない
      rear.rotation.z = -0.6;
      rear.position.y -= 0.22;
    }
    lamp.material = stage < 2 ? this.lit : this.unlit;
    const headlight = car.getObjectByName("headlight");
    if (headlight) headlight.visible = stage < 2;
  }

  /** pose は車の世界座標を返す local(左, 前) を持つ物。 */
  update(dt, damage, pose, debris, viewer) {
    if (pose.model && pose.model !== this.model) this.mount(pose.model);
    if (damage.stage !== this.stage || this.model.body.color.getHex() !== this.color) this.show(damage.stage);
    const smoke = SMOKE[this.stage];
    if (!smoke) return;
    const at = pose.local(0, 0);
    if (viewer && Math.hypot(at.x - viewer.x, at.z - viewer.z) > SMOKE_RANGE) return;
    this.sinceSmoke += dt;
    if (this.sinceSmoke < SMOKE_INTERVAL) return;
    this.sinceSmoke = 0;
    const [left, up, forward] = HOOD;
    debris.emit({ ...pose.local(left, forward), y: up }, {
      shape: "smoke", ...smoke, radius: 0.25, speed: 0.25, up: 0.5, gravity: -1.3, drag: 1.5, life: 1.5,
    });
  }
}
