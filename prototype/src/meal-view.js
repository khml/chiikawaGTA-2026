// 食事の間の進め方。仲間を集め、食べる姿と食べ物を見せ、店の人の言葉を出す。決まりは meal.ts が持つ。
import * as THREE from "three";
import { WALK_SPEED } from "./character.js";
import { DISHES, Eating, EFFECTS, MEAL_SEATS, mealRefusal } from "./meal.ts";
import { turnToward } from "./movement.ts";
import { applyPose, releasePose } from "./pose.js";
import { ball, box, rod } from "./props/shapes.js";
import { place, Sculpture } from "./style.js";
import { RESIDENT_VOICES } from "./voices.ts";
import { groundAt } from "./terrain.ts";

const SPEECH_SECONDS = 2.5;
const ARRIVED = 0.12;
// 仲間の頭が重ならず、手元の食べ物が見えるよう、上から引いて映す
const CAMERA = { pitch: 0.6, distance: 4.8 };
// 真正面だと、口元の食べ物が顔を隠す
const FACING = 0.45;
// 手元から口元まで。顔の前に出ないと、大きな頭に隠れる
const HELD = { y: 0.34, z: 0.44 };
const BITE = 0.14;

const stick = (s) => s.add(rod(0.015, 0.015, 0.26, 5), "#b98a5a", [0, -0.08, 0]);

const FOODS = {
  ramen(s) {
    s.add(rod(0.15, 0.09, 0.12, 14), "#e0503f");
    s.add(rod(0.13, 0.13, 0.02, 14), "#f2c46a", [0, 0.06, 0]);
    s.add(ball, "#ffffff", [0.05, 0.08, 0], { scale: [0.045, 0.02, 0.045] });
    s.add(box(0.07, 0.09, 0.01), "#22432f", [-0.06, 0.1, -0.04]);
  },
  potluck(s) {
    s.add(rod(0.15, 0.12, 0.03, 14), "#ffffff");
    s.add(new THREE.CylinderGeometry(0.04, 0.11, 0.14, 3), "#fffdf2", [-0.02, 0.09, 0]);
    s.add(box(0.06, 0.05, 0.09), "#3c4a3e", [-0.02, 0.05, 0.02]);
    s.add(ball, "#e8453c", [0.09, 0.05, 0], { scale: [0.04, 0.04, 0.04] });
  },
  candy(s) {
    stick(s);
    for (const [x, y, r] of [[0, 0.08, 0.11], [-0.07, 0.06, 0.08], [0.07, 0.07, 0.08], [0, 0.16, 0.08]]) {
      s.add(ball, "#ffd1e0", [x, y, 0], { scale: [r, r, r] });
    }
  },
  apple(s) {
    stick(s);
    s.add(ball, "#e8453c", [0, 0.08, 0], { scale: [0.1, 0.095, 0.1] });
  },
  crepe(s) {
    s.add(new THREE.ConeGeometry(0.09, 0.24, 10), "#f2c98a", [0, -0.04, 0], { rotate: [Math.PI, 0, 0] });
    s.add(ball, "#ffffff", [0, 0.09, 0], { scale: [0.1, 0.06, 0.1] });
    s.add(ball, "#e8453c", [0, 0.15, 0], { scale: [0.04, 0.04, 0.04] });
  },
  petalbread(s) {
    s.add(ball, "#e8b06a", [0, 0, 0], { scale: [0.15, 0.09, 0.11] });
    for (const x of [-0.07, 0, 0.07]) s.add(ball, "#f7a9c4", [x, 0.085, 0.01], { scale: [0.03, 0.015, 0.03] });
  },
  teacookie(s) {
    s.add(rod(0.12, 0.12, 0.035, 14), "#b9cf7a", [0, 0.02, 0], { rotate: [0.9, 0, 0] });
    for (const [x, y] of [[-0.04, 0.05], [0.05, 0.03], [0, -0.02]]) s.add(ball, "#6f8f45", [x, y, 0.03], { scale: [0.02, 0.02, 0.015] });
  },
  flowercake(s) {
    s.add(rod(0.13, 0.13, 0.09, 14), "#f4dfb0");
    s.add(rod(0.135, 0.135, 0.04, 14), "#fffaf0", [0, 0.06, 0]);
    s.add(ball, "#f7a9c4", [0, 0.1, 0], { scale: [0.05, 0.03, 0.05] });
    for (const x of [-0.08, 0.08]) s.add(ball, "#9ccc5e", [x, 0.09, 0], { scale: [0.03, 0.015, 0.02] });
  },
};

function createFood(dish) {
  const s = new Sculpture();
  FOODS[dish](s);
  const group = new THREE.Group();
  place(s.geometry(), group);
  return group;
}

/**
 * state() は mealRefusal に渡す今の様子。walls(character) はそのキャラがよける物、
 * resident(who) は店の人（いなければ undefined）。
 */
export class MealView {
  constructor({ shop, view, bounds, walls, resident, state, say }) {
    this.shop = shop;
    this.view = view;
    this.bounds = bounds;
    this.walls = walls;
    this.resident = resident;
    this.state = state;
    this.say = say;
    this.eating = new Eating();
    this.table = null;
  }

  get active() {
    return this.eating.active;
  }

  /** spot は { dish, look, who?, onEaten? }。look は店や食卓のある所。onEaten は、途中でやめずに食べ終えたときに呼ぶ。 */
  start(spot, leader, friends) {
    const { price } = DISHES[spot.dish];
    const refused = mealRefusal(this.state()) ?? (this.shop.wallet.money < price ? `お金が足りないよ（${price}円）` : null);
    if (refused) return this.say(refused);
    const heading = Math.atan2(spot.look.x - leader.position.x, spot.look.z - leader.position.z);
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const eaters = [leader, ...friends].map((character, i) => {
      const [side, ahead] = i ? MEAL_SEATS[i - 1] : [0, 0];
      const { x, z } = leader.position;
      const seat = { x: x + side * cos + ahead * sin, z: z - side * sin + ahead * cos };
      return { character, seat, food: createFood(spot.dish) };
    });
    // 店の側から映すと、屋根や幹が手前に入る。通りの側から映し、食べる子がこちらを向く
    const [yaw] = [2.5, -2.5].map((side) => heading + side)
      .sort((a, b) => Math.cos(b - this.view.yaw) - Math.cos(a - this.view.yaw));
    this.table = { spot, eaters, yaw, time: 0 };
    this.view.sinceDrag = 1;
    this.eating.start(spot.dish);
    this.speak("eat");
  }

  /** 店の人がいれば、吹き出しと知らせで一言かける。before は知らせの先頭に付ける。 */
  speak(moment, before = "") {
    const { who } = this.table.spot;
    const voice = RESIDENT_VOICES[who];
    if (!voice) return before && this.say(before);
    const resident = this.resident(who);
    if (resident) resident.cheer = { text: voice[moment], hop: 0, left: SPEECH_SECONDS };
    this.say(`${before}${voice.name}「${voice[moment]}」`);
  }

  cancel() {
    if (!this.active) return;
    this.eating.cancel();
    this.clear();
    this.say("食べるのをやめたよ");
  }

  clear() {
    for (const { character, food } of this.table.eaters) {
      releasePose(character);
      food.removeFromParent();
    }
  }

  /** 食べている間の1コマ。交代、解散、移動の操作などがあればやめる。カメラの見る先と距離を返す。 */
  step(dt, leader, friends, input) {
    const { eaters, yaw } = this.table;
    const moved = input.forward || input.back || input.left || input.right || input.stick?.x || input.stick?.y;
    const changed = leader !== eaters[0].character || friends.length !== eaters.length - 1;
    const stopped = moved || changed || mealRefusal(this.state());
    const time = (this.table.time += dt);
    const bite = Math.max(0, Math.sin(time * 7));
    for (const { character, seat, food } of eaters) {
      releasePose(character);
      const { x, z } = character.position;
      const away = Math.hypot(seat.x - x, seat.z - z);
      const walking = character !== eaters[0].character && away > ARRIVED;
      const direction = walking ? { x: (seat.x - x) / away, z: (seat.z - z) / away } : { x: 0, z: 0 };
      const others = eaters.filter((o) => o.character !== character)
        .map((o) => ({ x: o.character.position.x, z: o.character.position.z, r: 0.38 }));
      character.update(dt, direction, WALK_SPEED * 1.6, [...this.walls(character), ...others], this.bounds);
      if (!walking) character.object.rotation.y = turnToward(character.object.rotation.y, yaw + FACING, dt * 8);
      applyPose(character, "eat", time);
      food.position.set(0, HELD.y + BITE * bite, HELD.z);
      character.object.add(food);
    }
    // 利用者が視点を動かしたら、そちらを優先する
    if (this.view.sinceDrag) {
      this.view.yaw = turnToward(this.view.yaw, yaw, dt * 3);
      this.view.pitch = THREE.MathUtils.damp(this.view.pitch, CAMERA.pitch, 4, dt);
    }

    if (stopped) this.cancel();
    else {
      const dish = this.eating.update(dt);
      if (dish) this.finish(dish);
    }
    const { x, z } = leader.position;
    return { focus: { x, y: groundAt(x, z) + 0.6, z }, distance: CAMERA.distance };
  }

  finish(dish) {
    this.clear();
    if (!this.shop.dine(dish)) return this.say("お金が足りないよ");
    this.table.spot.onEaten?.();
    this.speak("full", `ごちそうさま！ ${EFFECTS[DISHES[dish].effect].note}。`);
  }
}
