// キーかタッチの操作だけで、キャラや車を目的地まで動かす操縦役。位置を直接書き換えると、
// 物にふさがれて行けない場所や、時間が足りない依頼を見逃すので、遊びの確認ではこれを使う。
import { LANE_OFFSET } from "../src/layout.ts";

const CELL = 0.5;
const BODY = { walk: 0.35, drive: 1.25 };
// 目的地の上に車が止まっていても着けるよう、この距離までは物に重なる所も通す。
// 車がふさぐ幅（車の円0.85＋自分の1.25）より短いと、許した所の外に越えられない輪が残り、道がなくなる
const GOAL_REACH = { walk: 1.5, drive: 2.5 };
const KEYS = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d", KeyE: "e", Space: " ", ShiftLeft: "Shift" };
// touch.js のスティックが最大まで倒れる距離
const STICK = 52;
const FINGER = { stick: 1, prompt: 2, jump: 3 };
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
        const near = Math.hypot(ni - start[0], nk - start[1]) < 4 || far(ni, nk) < GOAL_REACH[mode] / CELL;
        const clear = free(ni, nk);
        if (!near && !clear) continue;
        // 物に触れた所からも出られるよう通すが、同じ値段にすると、触れている相手へ押し続ける
        push(cost + Math.hypot(di, dk) * (clear ? 1 : 8) * (mode === "drive" && !road.has(key(ni, nk)) ? 3 : 1), ni, nk, node);
      }
    }
  }
  return null;
}

/** 道筋を、進む向きの左の車線へ寄せる。道の真ん中を走ると、向こうから来る車とぶつかり続ける。 */
function keepLeft(path, { obstacles }) {
  const clear = (p) => obstacles.every((o) => !("r" in o) || Math.hypot(p.x - o.x, p.z - o.z) > o.r + BODY.drive);
  return path.map((p, i) => {
    const [a, b] = [path[Math.max(0, i - 4)], path[Math.min(path.length - 1, i + 4)]];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (i === path.length - 1 || !length) return p;
    const left = { x: p.x + ((b.z - a.z) / length) * LANE_OFFSET, z: p.z - ((b.x - a.x) / length) * LANE_OFFSET };
    return clear(left) ? left : p;
  });
}

/**
 * 車の傷みを、時間を進めるたびに見張る。大破した車は時間で直るので、終わりの値でなく一番大きい値を使う。
 * ぶつけた同じコマで降ろされるので、乗っている車だけでなく、すべての車を見る。
 * 返す関数で、判定と、強さの調整に使う値の表示をする。onFoot は、車を使わない依頼。
 */
export async function watchDamage({ check, ev }) {
  await ev(`(()=>{const advance=game.advance.bind(game);window.__damage=0;window.__drove=false;
    game.advance=s=>{advance(s);window.__drove||=game.driving>=0;
      window.__damage=Math.max(window.__damage,...game.cars.map(c=>c.damage.amount))}})()`);
  return async (label, { onFoot = false } = {}) => {
    if (onFoot) return console.log(`  ${label}: 運転なし（車を使わない依頼）`);
    const [drove, peak] = await ev("[window.__drove,Math.round(window.__damage)]");
    console.log(`  ${label}: 傷み${peak}`);
    check("普通の運転では、車が傷みきらない", drove && peak < 100, drove ? `傷み${peak}` : "運転を一度も測っていない");
  };
}

/** phone を渡すとタッチ、省くとキーで操作する。 */
export function createPilot({ adv, cmd, down, ev, middleOf, phone, up }) {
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

  const fingers = new Map();
  const centers = {};
  const send = (type, ids) => cmd("Input.dispatchTouchEvent", {
    type, touchPoints: ids.map((id) => ({ id, x: fingers.get(id)[0], y: fingers.get(id)[1] })),
  });
  /** 指を at へ置くか動かす。at がなければ離す。 */
  async function finger(name, at) {
    const id = FINGER[name];
    const now = fingers.get(id);
    if (!at) {
      if (!now) return;
      // touchEnd に並べた指が離れる。残る指を並べると、そちらが離れる
      await send("touchEnd", [id]);
      fingers.delete(id);
    } else if (!now) {
      fingers.set(id, at);
      await send("touchStart", [...fingers.keys()]);
    } else if (Math.hypot(at[0] - now[0], at[1] - now[1]) > 1) {
      fingers.set(id, at);
      // 描画を止めている間の touchMove は、次の入力が来るまで画面に届かない。少しずらしてもう一度送り、押し出す。
      // 返事は画面の更新を2回待つので、1つ目を待たずに2つ目を送る
      const first = send("touchMove", [...fingers.keys()]);
      fingers.set(id, [at[0] + 0.5, at[1]]);
      await Promise.all([first, send("touchMove", [...fingers.keys()])]);
    }
  }
  /** 中心からの傾き（長さ1以下、下が正）でスティックを倒す。null で離す。 */
  async function stick(tilt) {
    if (!tilt) return finger("stick");
    if (!fingers.has(FINGER.stick)) {
      centers.stick = await middleOf("#stick");
      await finger("stick", centers.stick);
    }
    const [x, y] = centers.stick;
    await finger("stick", [x + tilt[0] * STICK, y + tilt[1] * STICK]);
  }

  /** 画面の向きから左へ turn だけ回った方へ走る。stroll を付けると走らずに歩く。null で止まる。 */
  async function walk(turn, { stroll = false } = {}) {
    // この傾きは、walk-feel.ts で歩きの速さになる幅の中
    const tilt = stroll ? 0.52 : 1;
    if (phone) return stick(turn === null ? null : [-Math.sin(turn) * tilt, -Math.cos(turn) * tilt]);
    if (turn === null) return hold();
    // キーは8方向のうち、いちばん近いものを押す
    const eighth = Math.round(turn / (Math.PI / 4));
    const keys = [Math.abs(eighth) < 2 && "KeyW", Math.abs(eighth) > 2 && "KeyS",
      eighth > 0 && eighth < 4 && "KeyA", eighth < 0 && eighth > -4 && "KeyD"];
    return hold(...keys.filter(Boolean), ...(stroll ? [] : ["ShiftLeft"]));
  }
  /** pedal は "gas" / "brake" / "back"、steer は左が正で -1〜1。 */
  async function drive(pedal, steer = 0, speed = 0) {
    if (!phone) {
      const keys = [{ gas: "KeyW", brake: "Space", back: "KeyS" }[pedal], steer > 0 && "KeyA", steer < 0 && "KeyD"];
      return hold(...keys.filter(Boolean));
    }
    // 片手で遊び切れることを確かめるため、ボタンは使わない。急ブレーキはキーだけにあり、下へ倒し続けるとバックする
    if (pedal === "back" || (pedal === "brake" && speed > 0.6)) return stick([-steer * 0.7, 0.7]);
    // スティックでは、曲がりながら惰性で流せない。曲がるなら進む
    if (pedal === "gas" || (!pedal && steer)) return stick([-steer, -Math.sqrt(1 - steer ** 2)]);
    return stick(null);
  }
  async function release() {
    if (!phone) return hold();
    for (const name of Object.keys(FINGER)) await finger(name);
  }
  /** 乗る、降りる、お店に入る。 */
  async function use() {
    if (phone) {
      await finger("prompt", await middleOf("#prompt"));
      await finger("prompt");
    } else {
      await hold("KeyE");
      await hold();
    }
  }

  /** ジャンプのボタンを押す。歩きながら押せるよう、ほかの指とキーはそのままにする。 */
  async function tapJump() {
    if (phone) {
      await finger("jump", await middleOf("#jump"));
      return finger("jump");
    }
    await down("Space", " ");
    return up("Space", " ");
  }

  /** 長押しを見る確認のために、ジャンプのボタンを押したままにする。false で離す。 */
  async function holdJump(on) {
    if (phone) return finger("jump", on ? await middleOf("#jump") : null);
    return on ? down("Space", " ") : up("Space", " ");
  }

  // ジャンプ台は物理だけが知っていて、障害物の一覧にない。知らずに横から当たると、進めずに往復し続ける。
  // 斜めを向いて置いてあるので、長さに沿って並べた円で表す
  const RAMPS = `(game.features.get('loose')?.ramps??[]).flatMap(({x,z,heading,width,length})=>[-1,0,1].map(k=>(
    {x:x+Math.sin(heading)*k*length/3,z:z+Math.cos(heading)*k*length/3,r:width/2})))`;
  // 町めぐりバスは町の車の一覧にない。知らずに向かい合うと、互いに譲らず押し合い続ける
  const BUSES = `['bus','tour-bus'].flatMap(id=>game.features.get(id)?.vehicles??[])`;
  const map = (moving, swim) => ev(`(()=>{const walking=game.driving<0;return {bounds:game.bounds,
    obstacles:[...game.areas.flatMap(a=>a.obstacles).filter(o=>!${swim}||!o.water),...${RAMPS},
      ...game.cars.filter((c,i)=>i!==game.driving).flatMap(c=>c.circles),
      ...(${moving}?[...game.traffic.circles,...${BUSES},...(walking?game.villagers.circles:[])]:[])],
    lines:game.areas.flatMap(a=>[...a.roads.map(r=>r.points),...a.passages])}})()`);
  const state = (until = "false") => ev(`(()=>{window.__watch?.();const c=game.cars[game.driving]?.state;const p=c??game.characters[game.active].position;
    return {x:p.x,z:p.z,heading:c?.heading,speed:c?.speed,yaw:game.view.yaw,driving:Boolean(c),done:Boolean(${until})}})()`);

  /**
   * to へ向かい、until が真になったら止まる。until がなければ半径 reach で止まる。着けなければ false。
   * lane を付けると、車は左の車線を走る。swim を付けると、海も通る。
   * @param {{ x: number, z: number }} to
   * @param {{ reach?: number, until?: string, seconds?: number, lane?: boolean, swim?: boolean }} [options]
   */
  async function go(to, { reach = 0.5, until, seconds = 120, lane = false, swim = false } = {}) {
    const first = await state();
    const mode = first.driving ? "drive" : "walk";
    const plan = async (from, moving) => {
      const world = await map(moving, swim);
      // 動く車や人がふさいで道がなければ、どくまで今の道を進む
      const path = findPath(world, from, to, mode) ?? (moving && findPath(await map(false, swim), from, to, mode));
      return path && lane && mode === "drive" ? keepLeft(path, world) : path;
    };
    let path = await plan(first, false);
    if (!path) return false;
    const ahead = mode === "drive" ? 3.2 : 0.9;
    let at = 0;
    let arrived = false;
    let mark = first;
    let turning = false;
    for (let t = 0, tick = 1; t < seconds && !arrived; t += 0.1, tick++) {
      let s = await state(until);
      if (until ? s.done : Math.hypot(to.x - s.x, to.z - s.z) < reach) {
        arrived = true;
        break;
      }
      // 小回りできずに通り過ぎた点を追い続けると、同じ所を回り続ける。いちばん近い点まで先へ送る
      if (mode === "drive") {
        const far = (i) => Math.hypot(path[i].x - s.x, path[i].z - s.z);
        for (let i = at + 1; i < Math.min(path.length, at + 40); i++) if (far(i) < far(at)) at = i;
      }
      while (at < path.length - 1 && Math.hypot(path[at].x - s.x, path[at].z - s.z) < ahead) at++;
      // 1.5秒進めなければ、何かに引っかかっている。少し下がって、動く物もよける道を探し直す
      if (tick % 15 === 0) {
        if (Math.hypot(s.x - mark.x, s.z - mark.z) < (s.driving ? 0.8 : 0.5)) {
          const error = turnTo(s.heading ?? 0, Math.atan2(path[at].x - s.x, path[at].z - s.z));
          if (s.driving) await drive("back", -Math.sign(error));
          else await walk(turnTo(s.yaw + Math.PI, Math.atan2(s.x - path[at].x, s.z - path[at].z) + 0.8));
          await adv(s.driving ? 1.2 : 0.4);
          s = await state();
          path = (await plan(s, true)) ?? path;
          at = 0;
        }
        mark = s;
        continue;
      }
      const angle = Math.atan2(path[at].x - s.x, path[at].z - s.z);
      if (s.driving) {
        const error = turnTo(s.heading, angle);
        // 目的地が曲がれる円の内側にあると、周りを回り続ける。人と同じように、下がって向きを変える
        turning = Math.hypot(to.x - s.x, to.z - s.z) < 5 && Math.abs(error) > (turning ? 0.4 : 1);
        if (turning) {
          await drive("back", -Math.sign(error), s.speed);
          await adv(0.1);
          continue;
        }
        const rush = Math.abs(error) < 0.35 ? 9 : Math.abs(error) < 1.2 ? 3.5 : 2;
        const pedal = s.speed < rush ? "gas" : s.speed > rush + 1.5 ? "brake" : null;
        await drive(pedal, Math.abs(error) > 0.06 ? Math.sign(error) * Math.min(1, Math.abs(error) / 0.3) : 0, s.speed);
      } else {
        await walk(turnTo(s.yaw + Math.PI, angle));
      }
      await adv(0.1);
    }
    await release();
    return arrived;
  }

  async function stop() {
    for (let i = 0; i < 60; i++) {
      const { speed = 0 } = await state();
      if (Math.abs(speed) <= (phone ? 0.6 : 0.05)) break;
      await drive(speed > 0 ? "brake" : "gas", 0, speed);
      await adv(0.05);
    }
    await release();
  }
  return { drive, go, holdJump, release, state, stop, tapJump, use, walk };
}
