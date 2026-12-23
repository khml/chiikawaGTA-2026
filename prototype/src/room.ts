// 部屋の中の、描画に依存しない判定。座標は部屋の中心が原点で、扉は +Z の側。寸法と家具は rooms.ts が持つ。
import type { MissionBoard } from "./missions.ts";
import type { Point } from "./movement.ts";
import { BODY_RADIUS } from "./movement.ts";
import type { Room } from "./rooms.ts";
import { exitOf, HOME } from "./rooms.ts";

// 丸いおうちの値。部屋を指定しない所は、これを使う
export const ROOM = HOME.size;
export const WALK_RADIUS = HOME.size.walkRadius;
export const ROOM_DOOR = exitOf(HOME);
export const ROOM_SPOTS = HOME.standing;
export const ROOM_FURNITURE = HOME.furniture;

/** 壁に付いた物の向き（+Z からの角度）と幅。飾る場所は、これと重ならないように決める。 */
export const WINDOW_ANGLES = [Math.PI * 0.68, -Math.PI * 0.68, Math.PI * 0.33, -Math.PI * 0.33];
export const WINDOW_WIDTH = 1.3;
export const SHELF_WIDTH = 1.7;
export const DOOR_WIDTH = 1;

/** 家具と壁から押し戻した位置。 */
export function resolveInRoom({ x, z }: Point, { furniture, size: { walkRadius } }: Pick<Room, "furniture" | "size"> = HOME): Point {
  let p = { x, z };
  // 家具から押し出した先が壁の外になることがあるので、繰り返す
  for (let i = 0; i < 3; i++) {
    for (const o of furniture) {
      const distance = Math.hypot(p.x - o.x, p.z - o.z);
      const minimum = o.r + BODY_RADIUS;
      if (distance < minimum) {
        const k = minimum / (distance || 1);
        p = { x: o.x + (p.x - o.x) * k, z: distance ? o.z + (p.z - o.z) * k : o.z + minimum };
      }
    }
    const out = Math.hypot(p.x, p.z);
    if (out > walkRadius) p = { x: (p.x * walkRadius) / out, z: (p.z * walkRadius) / out };
  }
  return p;
}

/** 中心から radius 離れた所の天井の高さ。垂直な壁の上に、丸い天井が載る。 */
export const ceilingAt = (distance: number, { size: { radius, wallHeight, height } }: Pick<Room, "size"> = HOME) => wallHeight
  + (height - wallHeight) * Math.sqrt(Math.max(0, 1 - (distance / radius) ** 2));

const MARGIN = 0.25;
const NEAR = 2.6;
const STEEPEST = 1.25;

function reach(target: Point & { y: number }, yaw: number, pitch: number, wanted: number, room: Pick<Room, "size">) {
  const fits = (d: number) => {
    const flat = Math.cos(pitch) * d;
    const out = Math.hypot(target.x + Math.sin(yaw) * flat, target.z + Math.cos(yaw) * flat);
    return out <= room.size.radius - MARGIN && target.y + Math.sin(pitch) * d <= ceilingAt(out, room) - MARGIN;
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
export function fitCamera(target: Point & { y: number }, yaw: number, pitch: number, wanted: number, room: Pick<Room, "size"> = HOME) {
  let view = { pitch, distance: reach(target, yaw, pitch, wanted, room) };
  for (let p = pitch + 0.05; view.distance < NEAR && p <= STEEPEST; p += 0.05) {
    const distance = reach(target, yaw, p, wanted, room);
    if (distance > view.distance) view = { pitch: p, distance };
  }
  return view;
}

/** 入れないときは、その理由。 */
export const blockedReason = (board: Pick<MissionBoard, "active">, room: Room = HOME) =>
  (board.active ? `依頼の途中は、${room === HOME ? "おうち" : "中"}に入れないよ` : null);
