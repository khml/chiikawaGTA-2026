// キーを押すだけで、キャラや車を目的地まで動かす操縦役。位置を直接書き換えると、
// 物にふさがれて行けない場所や、時間が足りない依頼を見逃すので、遊びの確認ではこれを使う。
const CELL = 0.5;
const BODY = { walk: 0.35, drive: 1.25 };
const KEYS = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d", Space: " ", ShiftLeft: "Shift" };
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** 物をよけて from から to へ行く道筋。車では、道の上を選んで通る。 */
export function findPath({ bounds, obstacles, lines }, from, to, mode) {
  const size = BODY[mode];
  const key = (i, k) => i * 4096 + k;
  const seen = new Map();
  const buckets = new Map();
  for (const o of obstacles) {
    const [x, z, r] = "r" in o ? [o.x, o.z, o.r] : [(o.minX + o.maxX) / 2, (o.minZ + o.maxZ) / 2, Math.max(o.maxX - o.minX, o.maxZ - o.minZ) / 2];
    for (let i = Math.floor((x - r - 2) / 4); i <= (x + r + 2) / 4; i++) {
      for (let k = Math.floor((z - r - 2) / 4); k <= (z + r + 2) / 4; k++) {
        if (!buckets.has(key(i, k))) buckets.set(key(i, k), []);
        buckets.get(key(i, k)).push(o);
      }
    }
  }
  const gap = (x, z, o) => ("r" in o ? Math.hypot(x - o.x, z - o.z) - o.r
    : Math.hypot(Math.max(o.minX - x, 0, x - o.maxX), Math.max(o.minZ - z, 0, z - o.maxZ)));
  const road = new Set(lines.flat().flatMap(({ x, z }) => {
    const cells = [];
    for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) cells.push(key(Math.round(x / CELL) + i, Math.round(z / CELL) + k));
    return cells;
  }));
  const free = (i, k) => {
    const [x, z] = [i * CELL, k * CELL];
    return bounds.some((b) => x > b.minX + size && x < b.maxX - size && z > b.minZ + size && z < b.maxZ - size)
      && !(buckets.get(key(Math.floor(x / 4), Math.floor(z / 4))) ?? []).some((o) => gap(x, z, o) < size);
  };
  const [gi, gk] = [Math.round(to.x / CELL), Math.round(to.z / CELL)];
  const start = [Math.round(from.x / CELL), Math.round(from.z / CELL)];
  const far = (i, k) => Math.hypot(i - gi, k - gk);
  const queue = [[]];
  const push = (cost, i, k, before) => {
    const level = Math.floor(cost + far(i, k));
    (queue[level] ??= []).push([cost, i, k, before]);
  };
  push(0, ...start, null);
  for (let level = 0; level < queue.length; level++) {
    while (queue[level]?.length) {
      const node = queue[level].pop();
      const [cost, i, k] = node;
      if (seen.has(key(i, k)) && seen.get(key(i, k)) <= cost) continue;
      seen.set(key(i, k), cost);
      if (far(i, k) < 1) {
        const path = [to];
        for (let at = node; at; at = at[3]) path.unshift({ x: at[1] * CELL, z: at[2] * CELL });
        return path;
      }
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const [ni, nk] = [i + di, k + dk];
        const near = Math.hypot(ni - start[0], nk - start[1]) < 4 || far(ni, nk) < 3;
        if (!near && !free(ni, nk)) continue;
        push(cost + Math.hypot(di, dk) * (mode === "drive" && !road.has(key(ni, nk)) ? 3 : 1), ni, nk, node);
      }
    }
  }
  return null;
}

export function createPilot({ adv, down, ev, up }) {
  const pressed = new Set();
  /** 押しているキーを wanted だけにする。 */
  async function hold(...wanted) {
    for (const code of [...pressed]) {
      if (wanted.includes(code)) continue;
      await up(code, KEYS[code]);
      pressed.delete(code);
    }
    for (const code of wanted) {
      if (pressed.has(code)) continue;
      await down(code, KEYS[code]);
      pressed.add(code);
    }
  }
  const map = () => ev(`({bounds:game.bounds,obstacles:game.areas.flatMap(a=>a.obstacles),
    lines:game.areas.flatMap(a=>[...a.roads.map(r=>r.points),...a.passages])})`);
  const state = () => ev(`(()=>{const c=game.cars[game.driving]?.state;const p=c??game.characters[game.active].position;
    return {x:p.x,z:p.z,heading:c?.heading,speed:c?.speed,yaw:game.view.yaw,driving:Boolean(c)}})()`);

  /** to へ向かい、until が真になるか、半径 reach に入ったら止まる。着けなければ false。 */
  async function go(to, { reach = 0.5, until, seconds = 120 } = {}) {
    const first = await state();
    const mode = first.driving ? "drive" : "walk";
    const path = findPath(await map(), first, to, mode);
    if (!path) return false;
    const ahead = mode === "drive" ? 3.2 : 0.9;
    let at = 0;
    let arrived = false;
    for (let t = 0; t < seconds && !arrived; t += 0.1) {
      const s = await state();
      if (Math.hypot(to.x - s.x, to.z - s.z) < reach || (until && (await ev(until)))) {
        arrived = true;
        break;
      }
      while (at < path.length - 1 && Math.hypot(path[at].x - s.x, path[at].z - s.z) < ahead) at++;
      const angle = Math.atan2(path[at].x - s.x, path[at].z - s.z);
      if (s.driving) {
        const error = turnTo(s.heading, angle);
        const rush = Math.abs(error) < 0.35 ? 9 : 3.5;
        const keys = [s.speed < rush ? "KeyW" : s.speed > rush + 1.5 ? "Space" : null, error > 0.06 ? "KeyA" : error < -0.06 ? "KeyD" : null];
        await hold(...keys.filter(Boolean));
      } else {
        // カメラの向きから見た8方向のうち、いちばん近いものを押す
        const turn = Math.round(turnTo(s.yaw + Math.PI, angle) / (Math.PI / 4));
        const keys = [Math.abs(turn) < 2 && "KeyW", Math.abs(turn) > 2 && "KeyS", turn > 0 && turn < 4 && "KeyA", turn < 0 && turn > -4 && "KeyD"];
        await hold(...keys.filter(Boolean), "ShiftLeft");
      }
      await adv(0.1);
    }
    await hold();
    return arrived;
  }

  async function stop() {
    await hold("Space");
    for (let i = 0; i < 40 && Math.abs((await state()).speed ?? 0) > 0.05; i++) await adv(0.1);
    await hold();
  }
  return { go, hold, stop, state };
}
