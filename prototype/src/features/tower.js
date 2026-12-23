// 展望台で遊ぶ。扉から昇り、上を歩き、望遠鏡でのぞき、ボタンかモモンガの滑空で降りる。決まりは areas/meadow/tower.ts。
import * as THREE from "three";
import {
  around, creekCircles, DECK_HEIGHT, DECK_RADIUS, deckSpots, doorOf, doorSpots, FACE, keepOnDeck, scopeOf, startGlide, stepGlide,
} from "../areas/meadow/tower.ts";
import { landingSpot } from "../flying.ts";
import { element } from "../sheet.js";
import { jumpSpeedFor, talentOf } from "../talents.ts";
import { JUMP_SPEED } from "../character.js";

const DOOR_REACH = 1.1;
const SCOPE_REACH = 0.9;
const DECK_VIEW = { distance: 7.5, pitch: 0.22 };
// 縦持ちは画角が広いので、角度を決めずに割合で寄せる
const SCOPE_ZOOM = 3;
// カメラの位置を目の所に保ったまま向きを変えられるよう、注視点を目のすぐ先に置く
const SCOPE_ARM = 0.6;
// 上にいる間は、霧をこの倍に遠ざける。far は、カメラが描ける距離を超えない
const FOG = { near: 2.2, far: 1.8, most: 215 };

const LENS = "position:fixed;inset:0;pointer-events:none;background:radial-gradient(circle closest-side at center,transparent 88%,#2b2118e6 92%)";

export function create(town) {
  const meadow = town.world.areas.find((area) => area.outskirts);
  if (!meadow) return { id: "tower" };
  const center = meadow.outskirts.reserved.tower;
  const { view, camera } = town;
  const creek = creekCircles(meadow.outskirts.creek);
  const lens = element("div", "", null, { hidden: true });
  lens.style.cssText = LENS;
  // 画面の部品より下に重ねる
  document.querySelector("canvas").after(lens);

  /** 上にいる間だけある。 */
  let up = null;

  const settleAt = (character, { x, z }, height) => {
    character.position.set(x, height, z);
    character.ground = height;
    character.verticalSpeed = 0;
    character.speed = 0;
    character.following = false;
    character.object.rotation.x = 0;
  };

  /** 遠くから見ると線はほとんど見えないので、上では輪郭線を省いて描く回数を減らす。 */
  function hideInk() {
    const hidden = [];
    const { detail } = town.views[town.world.areas.indexOf(meadow)];
    detail.traverse((o) => {
      if (!o.isMesh || o.material.side !== THREE.BackSide || !o.visible || o.parent.userData.tower) return;
      o.visible = false;
      hidden.push(o);
    });
    return hidden;
  }

  function moveAll(spots, height, heading) {
    const { leader } = town;
    [leader, ...town.characters.filter((c) => c !== leader)].forEach((c, i) => {
      settleAt(c, spots[i], height);
      c.object.rotation.y = heading;
    });
    town.crew.strolls.forEach((stroll) => stroll.stop());
    view.target = null;
    town.around.visit(leader.position);
  }

  function climb() {
    if (town.features.get("friends")?.playing) return town.say("あそびが終わってから、のぼろう");
    town.around.showAll();
    up = { before: { distance: view.distance, pitch: view.pitch }, ink: hideInk(), peek: null, glide: null };
    moveAll(deckSpots(center, town.characters.length), DECK_HEIGHT, FACE);
    Object.assign(view, DECK_VIEW, { yaw: FACE + Math.PI });
    town.say("展望台にのぼったよ");
  }

  /** 地上の様子へ戻す。キャラクターの位置は呼ぶ側が決める。 */
  function leave() {
    stopPeek();
    up.ink.forEach((line) => (line.visible = true));
    Object.assign(view, up.before);
    up = null;
  }

  function descend() {
    leave();
    moveAll(doorSpots(center), 0, FACE);
  }

  function peek() {
    up.peek = { yaw: view.yaw, pitch: view.pitch, distance: view.distance, fov: camera.fov };
    Object.assign(view, { yaw: FACE + Math.PI, pitch: 0.16, target: null });
    lens.hidden = false;
    town.say("画面をなぞると、見る向きが変わるよ");
  }

  function stopPeek() {
    if (!up?.peek) return;
    const { fov, ...before } = up.peek;
    up.peek = null;
    Object.assign(view, before, { target: null });
    camera.fov = fov;
    camera.updateProjectionMatrix();
    lens.hidden = true;
  }
  // 画面の向きが変わると camera.js が画角を決め直すので、戻す先もそれに合わせる
  addEventListener("resize", () => up?.peek && (up.peek.fov = camera.fov));

  function glide(repeated) {
    const { leader } = town;
    if (repeated || !leader.grounded) return;
    // 向かう先は画面の奥。視点を回すと曲がれる
    up.glide = { who: leader, ...startGlide(leader.position, leader.position.y, view.yaw + Math.PI) };
    view.distance = 6;
    town.say("視点を回すと、向きが変わるよ");
  }

  const jump = () => town.leader.jump(jumpSpeedFor(talentOf(town.leader.name), town.shop.effect.jumpSpeed ?? JUMP_SPEED));

  /** 物、水、車、人をよけて降りられる所。taken は、先に降りた仲間の分。 */
  const landing = (from, taken = []) => landingSpot(from, {
    obstacles: [...town.obstacles(), ...creek, ...town.cars.flatMap((car) => car.circles), ...town.movers(), ...taken],
    // 空から降りるので、途中の壁は数えない
    walls: [], bounds: town.bounds, fallback: doorOf(center),
  });

  function land() {
    const { who, x, z, heading } = up.glide;
    leave();
    settleAt(who, { x, z }, 0);
    const taken = [{ x, z, r: 0.45 }];
    for (const c of town.characters) {
      if (c === who) continue;
      const spot = landing(around({ x, z }, heading + Math.PI + (taken.length - 2) * 0.9, 1), taken);
      settleAt(c, spot, 0);
      c.object.rotation.y = heading;
      taken.push({ ...spot, r: 0.45 });
    }
    town.crew.strolls.forEach((stroll) => stroll.stop());
    town.around.visit(who.position);
    town.say("ふんわり着いたよ");
  }

  function stepGliding(dt) {
    const { glide: state } = up;
    stepGlide(state, dt, {
      heading: view.yaw + Math.PI, center, limit: meadow.half - 5, landing,
    });
    const { who } = state;
    // 地面の高さごと動かすと、落ちる計算に引かれず、塔の下の物にも押されない
    settleAt(who, state, state.height);
    who.object.rotation.set(0.4, state.heading, 0);
    if (state.done) land();
  }

  /** ほかの遊びがキャラクターの地面や霧を決めたあとに呼ぶ。 */
  function settle(dt, { paused }) {
    if (!up) return;
    const { fog } = town.scene;
    // 天気（features/weather.js）が毎回決め直すので、掛けても重ならない
    fog.near *= FOG.near;
    fog.far = Math.min(FOG.most, fog.far * FOG.far);
    if (up.glide) {
      if (!paused) stepGliding(dt);
      if (!up) return;
    } else if (Math.hypot(town.leader.position.x - center.x, town.leader.position.z - center.z) > DECK_RADIUS * 3) {
      // ほかの遊びがキャラクターを遠くへ置き直したら、地上に戻ったことにする
      for (const c of town.characters) settleAt(c, c.position, 0);
      return leave();
    }
    for (const c of town.characters) {
      if (c === up.glide?.who) continue;
      Object.assign(c.position, keepOnDeck(center, c.position));
      c.ground = DECK_HEIGHT;
      if (c.position.y < DECK_HEIGHT) c.position.y = DECK_HEIGHT;
    }
    if (up.peek && camera.fov !== up.peek.fov / SCOPE_ZOOM) {
      camera.fov = up.peek.fov / SCOPE_ZOOM;
      camera.updateProjectionMatrix();
    }
  }

  return {
    id: "tower",
    settle,
    get aloft() { return Boolean(up); },
    get gliding() { return up?.glide ?? null; },
    /** 開き直すと地上から始まるので、上にいる間に残す場所は扉の前にする。 */
    get ground() { return up ? doorOf(center) : null; },
    target({ x, z, indoors }) {
      if (indoors) return null;
      if (up) {
        // 上には、ほかに使える相手がない。地上の物が下から選ばれないようにする
        const scope = scopeOf(center);
        return Math.hypot(x - scope.x, z - scope.z) < SCOPE_REACH
          ? { gap: -1, label: "望遠鏡をのぞく", use: peek } : { gap: -1, label: "展望台を降りる", use: descend };
      }
      const door = doorOf(center);
      const gap = Math.hypot(x - door.x, z - door.z);
      return gap < DOOR_REACH ? { gap, label: "展望台にのぼる", use: climb } : null;
    },
    get busy() {
      if (up?.peek) return { label: "望遠鏡をやめる", use: stopPeek };
      if (up?.glide) return { label: "すぐに着地する", use: () => (up.glide.hurried = true) };
      return null;
    },
    /** 上では、この役目がプロペラの飛び立ちの代わりになる（上からは飛べない）。 */
    get action() {
      if (!up || up.peek || up.glide) return null;
      return talentOf(town.leader.name).glide ? { label: "滑空する", use: glide } : { label: "ジャンプ", use: jump };
    },
    get shot() {
      if (!up) return null;
      if (up.peek) {
        // 手すりや小屋が映り込まないよう、見る向きの側の縁の外から見る
        const eye = around(center, view.yaw + Math.PI, DECK_RADIUS + 0.3);
        const reach = SCOPE_ARM * Math.cos(view.pitch);
        return {
          focus: { x: eye.x - Math.sin(view.yaw) * reach, y: DECK_HEIGHT + 1.4 - SCOPE_ARM * Math.sin(view.pitch), z: eye.z - Math.cos(view.yaw) * reach },
          distance: SCOPE_ARM,
        };
      }
      const { x, y, z } = up.glide ? { x: up.glide.x, y: up.glide.height, z: up.glide.z } : town.leader.position;
      return { focus: { x, y: y + 0.75, z }, distance: view.distance };
    },
    /** 上の仲間は、呼んでいなくても、その場で待つ。 */
    drive: (character) => (up && character !== town.leader ? { direction: { x: 0, z: 0 } } : null),
    close: stopPeek,
  };
}

/** 天気が霧を、置き物の遊びがキャラクターの地面を決めるので、展望台の仕上げはその後に並べる。 */
export function createSettle(town) {
  return { id: "tower-settle", step: (dt, now) => town.features.get("tower").settle?.(dt, now) };
}
