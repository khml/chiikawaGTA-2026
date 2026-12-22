import assert from "node:assert/strict";
import { test } from "node:test";
import { BODY_RADIUS } from "../src/movement.js";
import {
  blockedReason, ceilingAt, fitCamera, resolveInRoom, ROOM, ROOM_DOOR, ROOM_FURNITURE, ROOM_SPOTS, WALK_RADIUS,
} from "../src/room.js";

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const DEGREES = Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12);

/** 当たり判定を受けながら from から to へまっすぐ進み、たどり着いた位置を返す。 */
function walk(from, to) {
  const steps = Math.ceil(gap(from, to) / 0.1);
  let p = from;
  for (let i = 0; i < steps; i++) {
    p = resolveInRoom({ x: p.x + (to.x - from.x) / steps, z: p.z + (to.z - from.z) / steps });
  }
  return p;
}

test("どの向きへ歩いても、部屋の歩ける丸から出ない", () => {
  for (const a of DEGREES) {
    const reached = walk(ROOM_SPOTS[0], { x: Math.sin(a) * 9, z: Math.cos(a) * 9 });
    assert.ok(Math.hypot(reached.x, reached.z) <= WALK_RADIUS + 1e-6, `${a}`);
  }
});

test("家具には、体の半径より近づけない", () => {
  assert.ok(ROOM_FURNITURE.length >= 3);
  for (const item of ROOM_FURNITURE) {
    for (const from of ROOM_SPOTS) {
      assert.ok(gap(walk(from, item), item) >= item.r + BODY_RADIUS - 0.01, item.kind);
    }
  }
});

test("入ったときの4人の立ち位置は、互いにも家具にも重ならない", () => {
  assert.equal(ROOM_SPOTS.length, 4);
  ROOM_SPOTS.forEach((spot, i) => {
    assert.ok(gap(resolveInRoom(spot), spot) < 1e-6, `${i}`);
    ROOM_SPOTS.slice(i + 1).forEach((other) => assert.ok(gap(spot, other) >= BODY_RADIUS * 2, `${i}`));
  });
});

test("扉の前は、入った位置から歩いて着ける", () => {
  assert.ok(gap(walk(ROOM_SPOTS[0], ROOM_DOOR), ROOM_DOOR) < 0.05);
});

test("どこに立ってどの向きから見ても、カメラは部屋の内側で、キャラから離れている", () => {
  for (const at of DEGREES) {
    for (const radius of [0, 1.5, WALK_RADIUS]) {
      const target = { x: Math.sin(at) * radius, y: 0.8, z: Math.cos(at) * radius };
      for (const yaw of DEGREES) {
        for (const pitch of [0.15, 0.5, 1.0]) {
          const view = fitCamera(target, yaw, pitch, 7);
          const flat = Math.cos(view.pitch) * view.distance;
          const x = target.x + Math.sin(yaw) * flat;
          const z = target.z + Math.cos(yaw) * flat;
          const y = target.y + Math.sin(view.pitch) * view.distance;
          const out = Math.hypot(x, z);
          const where = JSON.stringify({ at, radius, yaw, pitch, view });
          assert.ok(out < ROOM.radius && y < ceilingAt(out), where);
          assert.ok(view.distance >= 2.4, where);
        }
      }
    }
  }
});

test("依頼の途中は入れず、理由を返す", () => {
  assert.equal(blockedReason({ active: false }), null);
  assert.match(blockedReason({ active: true }), /依頼の途中/);
});
