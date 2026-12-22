// 描画に依存しない移動と当たり判定。座標は地面上の (x, z)。

export const BODY_RADIUS = 0.36;

/** 視点の向きを基準にした入力を、長さ1以下の進行方向へ変える。 */
export function inputDirection(input, cameraYaw) {
  const right = input.stick ? input.stick.x : (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const forward = input.stick ? -input.stick.y : (input.forward ? 1 : 0) - (input.back ? 1 : 0);
  const length = Math.hypot(right, forward);
  if (!length) return { x: 0, z: 0 };
  const sin = Math.sin(cameraYaw);
  const cos = Math.cos(cameraYaw);
  return {
    x: (right * cos - forward * sin) / length,
    z: (-right * sin - forward * cos) / length,
  };
}

function pushOutOfCircle(p, circle, radius) {
  const dx = p.x - circle.x;
  const dz = p.z - circle.z;
  const distance = Math.hypot(dx, dz);
  const minimum = radius + circle.r;
  if (distance >= minimum) return p;
  if (distance === 0) return { x: circle.x + minimum, z: circle.z };
  return {
    x: circle.x + (dx / distance) * minimum,
    z: circle.z + (dz / distance) * minimum,
  };
}

function pushOutOfBox(p, box, radius) {
  const nearX = Math.max(box.minX, Math.min(p.x, box.maxX));
  const nearZ = Math.max(box.minZ, Math.min(p.z, box.maxZ));
  if (nearX !== p.x || nearZ !== p.z) {
    return pushOutOfCircle(p, { x: nearX, z: nearZ, r: 0 }, radius);
  }
  const exits = [
    { depth: p.x - box.minX, x: box.minX - radius, z: p.z },
    { depth: box.maxX - p.x, x: box.maxX + radius, z: p.z },
    { depth: p.z - box.minZ, x: p.x, z: box.minZ - radius },
    { depth: box.maxZ - p.z, x: p.x, z: box.maxZ + radius },
  ];
  const { x, z } = exits.reduce((a, b) => (a.depth <= b.depth ? a : b));
  return { x, z };
}

/** 障害物と町の端から押し戻した位置を返す。 */
export function resolvePosition(position, obstacles, halfSize, radius = BODY_RADIUS) {
  let p = { x: position.x, z: position.z };
  // 1つから押し出した先が別の障害物の中になることがあるので、繰り返す
  for (let i = 0; i < 3; i++) {
    for (const o of obstacles) {
      p = "r" in o ? pushOutOfCircle(p, o, radius) : pushOutOfBox(p, o, radius);
    }
  }
  const limit = halfSize - radius;
  return {
    x: Math.max(-limit, Math.min(limit, p.x)),
    z: Math.max(-limit, Math.min(limit, p.z)),
  };
}

/** 角度を、近い回り方で目標へ近づける。 */
export function turnToward(current, target, amount) {
  const difference = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + difference * Math.min(1, amount);
}
