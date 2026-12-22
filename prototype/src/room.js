// 丸いおうちの部屋の、描画に依存しない寸法と判定。座標は部屋の中心が原点で、扉は +Z の側。
import { BODY_RADIUS } from "./movement.js";

// 歩ける丸を壁よりかなり内側にするのは、壁ぎわでもカメラがキャラの後ろに回れるようにするため
export const ROOM = { radius: 4.6, wallHeight: 3, height: 5 };
export const WALK_RADIUS = 3;

export const ROOM_DOOR = { x: 0, z: WALK_RADIUS };
export const ROOM_SPOTS = [{ x: 0, z: 2.3 }, { x: -0.85, z: 1.8 }, { x: 0.85, z: 1.8 }, { x: 0, z: 1.25 }];

export const ROOM_FURNITURE = [
  { kind: "table", x: 0, z: -0.5, r: 0.6 },
  { kind: "futon", x: -2.4, z: -1.1, r: 0.75 },
  { kind: "kitchen", x: 2.45, z: -1.15, r: 0.65 },
];

/** 壁に付いた物の向き（+Z からの角度）と幅。飾る場所は、これと重ならないように決める。 */
export const WINDOW_ANGLES = [Math.PI * 0.68, -Math.PI * 0.68, Math.PI * 0.33, -Math.PI * 0.33];
export const WINDOW_WIDTH = 1.3;
export const SHELF_WIDTH = 1.7;
export const DOOR_WIDTH = 1;

/** 家具と壁から押し戻した位置。 */
export function resolveInRoom({ x, z }) {
  let p = { x, z };
  // 家具から押し出した先が壁の外になることがあるので、繰り返す
  for (let i = 0; i < 3; i++) {
    for (const o of ROOM_FURNITURE) {
      const distance = Math.hypot(p.x - o.x, p.z - o.z);
      const minimum = o.r + BODY_RADIUS;
      if (distance < minimum) {
        const k = minimum / (distance || 1);
        p = { x: o.x + (p.x - o.x) * k, z: distance ? o.z + (p.z - o.z) * k : o.z + minimum };
      }
    }
    const out = Math.hypot(p.x, p.z);
    if (out > WALK_RADIUS) p = { x: (p.x * WALK_RADIUS) / out, z: (p.z * WALK_RADIUS) / out };
  }
  return p;
}

/** 中心から radius 離れた所の天井の高さ。垂直な壁の上に、丸い天井が載る。 */
export const ceilingAt = (radius) => ROOM.wallHeight
  + (ROOM.height - ROOM.wallHeight) * Math.sqrt(Math.max(0, 1 - (radius / ROOM.radius) ** 2));

const MARGIN = 0.25;
const NEAR = 2.6;
const STEEPEST = 1.25;

function reach(target, yaw, pitch, wanted) {
  const fits = (d) => {
    const flat = Math.cos(pitch) * d;
    const out = Math.hypot(target.x + Math.sin(yaw) * flat, target.z + Math.cos(yaw) * flat);
    return out <= ROOM.radius - MARGIN && target.y + Math.sin(pitch) * d <= ceilingAt(out) - MARGIN;
  };
  if (fits(wanted)) return wanted;
  let [near, far] = [0, wanted];
  for (let i = 0; i < 16; i++) {
    const mid = (near + far) / 2;
    if (fits(mid)) near = mid;
    else far = mid;
  }
  return near;
}

/**
 * カメラを部屋の中に収める俯角と距離。壁を背にして近くなりすぎる場合は、上から見下ろして距離を稼ぐ。
 */
export function fitCamera(target, yaw, pitch, wanted) {
  let view = { pitch, distance: reach(target, yaw, pitch, wanted) };
  for (let p = pitch + 0.05; view.distance < NEAR && p <= STEEPEST; p += 0.05) {
    const distance = reach(target, yaw, p, wanted);
    if (distance > view.distance) view = { pitch: p, distance };
  }
  return view;
}

/** 入れないときは、その理由。 */
export const blockedReason = (board) => (board.active ? "依頼の途中は、おうちに入れないよ" : null);
