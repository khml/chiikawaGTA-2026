import * as THREE from "three";
import { coversHead, Wardrobe } from "./clothes.js";
import { createHat } from "./hats.js";
import { addInk, toon } from "./style.js";
import { resolvePosition, turnToward } from "./movement.ts";
import { SWIM_FROM } from "./sea.ts";
import { climbStep, groundAt, isHilly } from "./terrain.ts";

const GRAVITY = 9;
const BODY_CENTER = 0.7;
const BODY_REACH = 1.5;
export const JUMP_SPEED = 3.2;
const FADE_SECONDS = 0.18;
const BOARDING_SECONDS = 0.35;

export const WALK_SPEED = 0.9;
export const RUN_SPEED = 2.4;
// 車の屋根より高く跳べる速さ
export const DODGE_JUMP = 5.4;
const TUMBLE_SECONDS = 0.8;
const TUMBLE_SPEED = 2.6;

// 等倍再生で足が滑らない速さ。実際の速さとの比で再生速度を決める。
const NATURAL_SPEED = { Walk: 0.35, Run: 0.8 };
// 水の中の速さ。浅い所は歩く速さに掛け、泳ぎと浮き輪は上限にする
const WADE_PACE = 0.65;
const SWIM_SPEED = WALK_SPEED * 1.1;
const FLOAT_SPEED = 0.55;
// 手を離しても、しばらく漂う
const DRIFT = 0.7;
const FLOAT_SINK = 0.3;
// これより倒すと、顔が水に沈む
const SWIM_TILT = 0.68;
const CLIMB_SPEED = 1.6;
const DIVE_TILT = 1.35;
const DIVE_DEPTH = 1.5;
const SPLASH_SPEED = 2.2;
// 滑空で落ちる速さの上限と、そのとき前へ進む速さ
const GLIDE_FALL = 0.6;
export const GLIDE_SPEED = 2.6;
const GLIDE_TILT = 0.4;
// 浅瀬へ下りるときの段差を、浮いたと数えない
const GLIDE_FROM = 0.05;
// 坂では、1刻みに進んだ長さのこの割合までの上り下りに、足を付けたままにする。これより落ち込む所は、落ちる
const STRIDE_GRADE = 1.5;
const STRIDE_SLACK = 0.02;
// 足より、これ以上高い所に地面があるのは、平らな高さで置き直されたときだけ。登らせずに、地面へ移す
const BURIED = 1;
// 地面からこれより高く浮いていれば、崖の上へ滑空して渡れる。跳ぶ高さより大きくする
const OVER = 1;

// 比のとおりに回すと足が見えないほど速くなるので、多少の滑りを許して抑える
const MAX_PLAYBACK = 2.2;

export class Character {
  constructor(name, gltf, x, z) {
    this.name = name;
    this.object = gltf.scene;
    this.object.position.set(x, groundAt(x, z), z);
    // 泳ぐときの前への傾きを、向きを変えたあとに掛ける
    this.object.rotation.order = "YXZ";
    /** 海（sea.ts の createSea）。入れておくと、水に沈む。 */
    this.sea = null;
    this.floating = false;
    /** ジャンプ台などの上に立つときの、地面からの高さ。 */
    this.ground = 0;
    this.swum = 0;
    const meshes = [];
    this.skins = [];
    this.object.traverse((o) => {
      if (!o.isMesh) return;
      meshes.push(o);
      // 夜は体の色が道の色に近づき、小さい画面で見失う。体の模様のまま、うっすら光らせて浮かせる
      o.material = toon({ map: o.material.map, emissiveMap: o.material.map, emissive: "#ffffff", emissiveIntensity: 0 });
      this.skins.push(o.material);
      o.castShadow = true;
      // 当たり範囲が初期姿勢のままなので、動くと画面端で消えることがある
      o.frustumCulled = false;
    });
    meshes.forEach((o) => addInk(o));
    this.tail = this.object.getObjectByName("Tail");
    this.head = this.object.getObjectByName("Head");
    // 動き出す前の姿勢で測る。軽量化したモデルでは、スキン側の逆行列に縮尺が混ざっていて使えない
    this.object.updateMatrixWorld(true);
    this.headFromModel = this.head.matrixWorld.clone().invert().multiply(this.object.matrixWorld);
    this.wardrobe = new Wardrobe(this.object);
    this.riding = false;
    /** 仲間として追いかけている最中か。follow.js が決める。 */
    this.following = false;
    /** プロペラで飛んでいる間は真。高さは flying.ts が決める。 */
    this.flying = false;
    /** もぐって浮かび上がるまでの進み（0〜1）。もぐっていなければ0。 */
    this.dive = 0;
    this.tumbling = 0;
    this.verticalSpeed = 0;
    this.speed = 0;
    this.mixer = new THREE.AnimationMixer(this.object);
    this.actions = Object.fromEntries(
      gltf.animations.map((clip) => [clip.name, this.mixer.clipAction(clip)]));
    this.clip = "Idle";
    this.actions.Idle.play();
  }

  /**
   * 画面に入っていない間は描かせない。操作する4体は、どんな姿でも消えないよう、いつも描く。
   * 範囲は、立った姿の中心と、手を上げても座っても収まる半径（キャラの大きさ）で決める。姿から毎コマ測ると、描くより重い。
   */
  hideOffscreen() {
    this.object.updateMatrixWorld(true);
    const reach = new THREE.Sphere(new THREE.Vector3(0, BODY_CENTER, 0), BODY_REACH).applyMatrix4(this.object.matrixWorld);
    this.object.traverse((/** @type {any} */ o) => {
      if (!o.isSkinnedMesh) return;
      o.boundingSphere = reach.clone().applyMatrix4(o.matrixWorld.clone().invert());
      o.frustumCulled = true;
    });
  }

  setNight(amount) {
    this.skins.forEach((skin) => (skin.emissiveIntensity = amount * 0.06));
  }

  /** hat と clothes は品の id か null。 */
  wear({ hat = null, clothes = null }) {
    if (clothes !== this.clothesId) this.wardrobe.wear(clothes);
    this.clothesId = clothes;
    if (hat !== this.hatId) {
      this.hat?.removeFromParent();
      this.hat = hat && createHat(hat, this.head, this.headFromModel);
      this.hatId = hat;
    }
    if (this.hat) this.hat.visible = !coversHead(clothes);
  }

  get position() {
    return this.object.position;
  }

  get depth() {
    return this.sea?.depthAt(this.position) ?? 0;
  }

  get swimming() {
    return this.depth > SWIM_FROM;
  }

  /** 足を置く高さ。泳ぐときは、体の真ん中が水面に来るように、傾きに合わせて沈める。 */
  get floor() {
    if (!this.swimming) return groundAt(this.position.x, this.position.z) + this.ground - this.depth;
    const bob = 0.03 * Math.sin(this.swum * 2.1) - DIVE_DEPTH * Math.sin(Math.PI * this.dive);
    if (this.floating) return bob - FLOAT_SINK;
    return bob - 0.08 - 0.42 * Math.cos(this.object.rotation.x);
  }

  get grounded() {
    return this.position.y === 0 || this.position.y <= this.floor;
  }

  jump(speed = JUMP_SPEED) {
    if (this.grounded && !this.swimming) this.verticalSpeed = speed;
  }

  /** heading の向きへ飛ばされて、しりもちをつく。立ち上がるまでは動かせない。 */
  tumble(heading) {
    this.tumbling = TUMBLE_SECONDS;
    this.pushed = { x: Math.sin(heading), z: Math.cos(heading) };
    this.object.rotation.y = heading + Math.PI;
  }

  /** direction は長さ1以下の進行方向。glide は、落ちる間をゆるめたい（ボタンを押し続けている）とき真。 */
  update(dt, direction, maxSpeed, obstacles, bounds, glide = false) {
    if (this.tumbling > 0) return this.stepTumble(dt, obstacles, bounds);
    const diving = this.dive > 0;
    const moving = !diving && Math.hypot(direction.x, direction.z) > 0;
    const { depth, swimming } = this;
    const drifting = swimming && this.floating;
    const gliding = glide && !swimming && this.verticalSpeed <= 0 && this.position.y > this.floor + GLIDE_FROM;
    this.gliding = gliding;
    const pace = drifting ? Math.min(maxSpeed, FLOAT_SPEED) : swimming ? Math.min(maxSpeed, SWIM_SPEED) : gliding ? Math.max(maxSpeed, GLIDE_SPEED) : maxSpeed * (depth > 0 ? WADE_PACE : 1);
    this.speed = THREE.MathUtils.damp(this.speed, moving ? pace : 0, drifting ? DRIFT : 12, dt);

    if (moving) {
      this.object.rotation.y = turnToward(
        this.object.rotation.y, Math.atan2(direction.x, direction.z), dt * (drifting ? 3 : 12));
    }
    this.swum = swimming ? this.swum + dt : 0;
    // 前半は頭から水に入り、後半は体を起こして上がる
    const lean = diving ? (this.dive < 0.5 ? DIVE_TILT : 0) : swimming && moving && !drifting ? SWIM_TILT : gliding ? GLIDE_TILT : 0;
    this.object.rotation.x = THREE.MathUtils.damp(this.object.rotation.x, lean, 6, dt);
    const { y: facing } = this.object.rotation;
    const way = drifting ? { x: Math.sin(facing), z: Math.cos(facing) } : direction;
    // 立ち止まっていても、近づいてきた相手に場所を空けるために毎回判定する
    const stood = this.verticalSpeed <= 0 && this.position.y <= this.floor;
    const resolved = resolvePosition({
      x: this.position.x + way.x * this.speed * dt,
      z: this.position.z + way.z * this.speed * dt,
    }, obstacles, bounds);
    const next = this.climb(resolved);
    const stride = Math.hypot(next.x - this.position.x, next.z - this.position.z) * STRIDE_GRADE + STRIDE_SLACK;
    this.position.x = next.x;
    this.position.z = next.z;

    this.verticalSpeed -= GRAVITY * dt;
    if (gliding) this.verticalSpeed = Math.max(this.verticalSpeed, -GLIDE_FALL);
    const { floor } = this;
    const { y } = this.position;
    const fallen = y + this.verticalSpeed * dt;
    // 浜や桟橋へ上がるときは、一足で跳び上がらずに登る
    // 坂を下る足を浮かせると、跳べなくなり、滑空も始まる
    if (isHilly() && !swimming && (floor - y > BURIED || (stood && this.verticalSpeed <= 0 && Math.abs(floor - y) <= stride))) {
      this.position.y = floor;
      this.verticalSpeed = 0;
    } else this.position.y = fallen > floor ? fallen : y < floor ? Math.min(floor, y + CLIMB_SPEED * dt) : floor;
    this.splash = fallen <= floor && this.swimming && this.verticalSpeed < -SPLASH_SPEED;
    if (fallen <= floor) this.verticalSpeed = 0;
    if (diving) {
      // 落ちる速さに任せると、もぐる時間と深さがずれる
      this.position.y = floor;
      this.verticalSpeed = 0;
      this.splash = !this.dived;
    }
    this.dived = diving;

    this.animate(dt, moving);
  }

  /** 崖には上らせない。高く浮いている間は、下の地面を気にしない。 */
  climb(to) {
    if (!isHilly() || this.flying || this.position.y - groundAt(to.x, to.z) > OVER) return to;
    return climbStep(this.position, to);
  }

  stepTumble(dt, obstacles, bounds) {
    this.tumbling = Math.max(0, this.tumbling - dt);
    const left = this.tumbling / TUMBLE_SECONDS;
    const speed = TUMBLE_SPEED * Math.max(0, left * 2 - 1);
    const { x, z } = this.position;
    const next = resolvePosition({ x: x + this.pushed.x * speed * dt, z: z + this.pushed.z * speed * dt }, obstacles, bounds);
    const stopped = this.climb(next);
    this.position.set(stopped.x, groundAt(stopped.x, stopped.z), stopped.z);
    // 先に向きを回してから傾けないと、向きによって横へ倒れる
    this.object.rotation.order = "YXZ";
    this.object.rotation.x = -0.75 * Math.min(1, left * 3, (1 - left) * 8);
    this.speed = 0;
    this.verticalSpeed = 0;
    this.animate(dt, false);
  }

  startRiding() {
    this.tumbling = 0;
    this.object.rotation.x = 0;
    this.riding = true;
    this.boarding = { progress: 0, from: this.position.clone() };
    this.speed = 0;
    this.verticalSpeed = 0;
    this.object.rotation.x = 0;
  }

  /** 座席へ跳び乗り、そのあとは車と一緒に動く。tilt は車体の傾き（car.js の tilt）。 */
  ride(dt, seat, heading, tilt) {
    const { boarding } = this;
    boarding.progress = Math.min(1, boarding.progress + dt / BOARDING_SECONDS);
    const t = boarding.progress;
    this.position.copy(boarding.from).lerp(seat, t);
    this.position.y += Math.sin(Math.PI * t) * 0.6;
    this.object.rotation.y = turnToward(this.object.rotation.y, heading, t < 1 ? dt * 12 : 1);
    this.object.rotation.x = this.object.rotation.z = 0;
    if (tilt) this.object.quaternion.premultiply(tilt);
    this.animate(dt, false);
  }

  getOff({ x, z }) {
    this.riding = false;
    this.object.rotation.set(0, this.object.rotation.y, 0);
    this.position.set(x, groundAt(x, z), z);
  }

  animate(dt, moving) {
    const middle = (WALK_SPEED + RUN_SPEED) / 2;
    const { swimming } = this;
    // 泳ぐ動きはモデルにないので、手足は歩く動きでかく
    const next = swimming ? (this.floating ? "Idle" : "Walk") : !moving || this.flying || this.gliding ? "Idle" : this.speed > middle ? "Run" : "Walk";
    if (next !== this.clip) {
      this.actions[this.clip].fadeOut(FADE_SECONDS);
      this.actions[next].reset().fadeIn(FADE_SECONDS).play();
      this.clip = next;
    }
    const natural = NATURAL_SPEED[this.clip];
    this.actions[this.clip].timeScale =
      swimming ? (moving ? 1.8 : 0.8) : natural ? Math.min(MAX_PLAYBACK, this.speed / natural) : 1;
    this.mixer.update(dt);
    // 大きなしっぽが後ろの席に刺さるので、車内では小さくする
    this.tail.scale.setScalar(this.riding ? 0.4 : 1);
  }
}
