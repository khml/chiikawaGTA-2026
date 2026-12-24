// 高い床に昇って見渡す遊びの土台。展望台（tower.js）と木の上の家（treehouse.js）が使う。
// 上の床の大きさは lookout-deck.ts の決まりで、昇り降り、落ちない輪、望遠鏡を受け持つ。
import { around, DECK_RADIUS, deckSpots, keepOnDeck, scopeOf } from "../lookout-deck.ts";
import { element } from "../sheet.js";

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

/**
 * door は昇る所、exits(人数) は降りた直後の立ち位置。words は画面の言葉。
 * ink() は上にいる間だけ隠す物を返す。
 * role は上にいる間の行動ボタン（action）と、遊びの途中の役目（busy）を足し、床を離れるときに left が呼ばれる。
 * @param {any} town
 * @param {{ center: any, height: number, face: number, door: any, exits: (count: number) => any[], words: any,
 *   ink?: () => any[], role?: { action(): any, busy?(): any, left?(): void } }} options
 */
export function createLookout(town, {
  center, height, face, door, exits, words, ink = () => [], role,
}) {
  const { view, camera } = town;
  const lens = element("div", "", null, { hidden: true });
  lens.style.cssText = LENS;
  // 画面の部品より下に重ねる
  document.querySelector("canvas").after(lens);

  /** 上にいる間だけある。away は、床を離れて降りている子（who、x、z、height と step(dt)）。 */
  let up = null;

  const settleAt = (character, { x, z }, y) => {
    character.position.set(x, y, z);
    character.ground = y;
    character.verticalSpeed = 0;
    character.speed = 0;
    character.following = false;
    character.object.rotation.x = 0;
  };

  /** 全員を spots へ置く。先頭が操作中の子。 */
  function moveAll(spots, y, heading) {
    const { leader } = town;
    [leader, ...town.characters.filter((c) => c !== leader)].forEach((c, i) => {
      settleAt(c, spots[i], y);
      c.object.rotation.y = typeof heading === "function" ? heading(spots[i]) : heading;
    });
    town.crew.strolls.forEach((stroll) => stroll.stop());
    view.target = null;
    town.around.visit(leader.position);
  }

  function climb() {
    if (town.features.get("friends")?.playing) return town.say("あそびが終わってから、のぼろう");
    town.around.showAll();
    const hidden = ink();
    hidden.forEach((line) => (line.visible = false));
    up = { before: { distance: view.distance, pitch: view.pitch }, ink: hidden, peek: null, away: null };
    moveAll(deckSpots(center, town.characters.length, face), height, face);
    Object.assign(view, DECK_VIEW, { yaw: face + Math.PI });
    town.say(words.arrived);
  }

  /** 地上の様子へ戻す。キャラクターの位置は呼ぶ側が決める。 */
  function leave() {
    stopPeek();
    role.left?.();
    up.ink.forEach((line) => (line.visible = true));
    Object.assign(view, up.before);
    up = null;
  }

  function descend() {
    leave();
    moveAll(exits(town.characters.length), 0, face);
  }

  function peek() {
    up.peek = { yaw: view.yaw, pitch: view.pitch, distance: view.distance, fov: camera.fov };
    Object.assign(view, { yaw: face + Math.PI, pitch: 0.16, target: null });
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

  /** ほかの遊びがキャラクターの地面や霧を決めたあとに呼ぶ。 */
  function settle(dt, { paused }) {
    if (!up) return;
    const { fog } = town.scene;
    // 天気（features/weather.js）が毎回決め直すので、掛けても重ならない
    fog.near *= FOG.near;
    fog.far = Math.min(FOG.most, fog.far * FOG.far);
    if (up.away) {
      if (!paused) up.away.step(dt);
      if (!up) return;
    } else if (Math.hypot(town.leader.position.x - center.x, town.leader.position.z - center.z) > DECK_RADIUS * 3) {
      // ほかの遊びがキャラクターを遠くへ置き直したら、地上に戻ったことにする
      for (const c of town.characters) settleAt(c, c.position, 0);
      return leave();
    }
    for (const c of town.characters) {
      if (c === up.away?.who) continue;
      Object.assign(c.position, keepOnDeck(center, c.position, face));
      c.ground = height;
      if (c.position.y < height) c.position.y = height;
    }
    if (up.peek && camera.fov !== up.peek.fov / SCOPE_ZOOM) {
      camera.fov = up.peek.fov / SCOPE_ZOOM;
      camera.updateProjectionMatrix();
    }
  }

  return {
    settle,
    leave,
    settleAt,
    moveAll,
    get up() { return up; },
    get aloft() { return Boolean(up); },
    /** 開き直すと地上から始まるので、上にいる間に残す場所は昇る所にする。 */
    get ground() { return up ? door : null; },
    target({ x, z, indoors }) {
      if (indoors) return null;
      if (up) {
        // 上には、ほかに使える相手がない。地上の物が下から選ばれないようにする
        const scope = scopeOf(center, face);
        return Math.hypot(x - scope.x, z - scope.z) < SCOPE_REACH
          ? { gap: -1, label: "望遠鏡をのぞく", use: peek } : { gap: -1, label: words.down, use: descend };
      }
      const gap = Math.hypot(x - door.x, z - door.z);
      return gap < DOOR_REACH ? { gap, label: words.climb, use: climb } : null;
    },
    get busy() {
      if (up?.peek) return { label: "望遠鏡をやめる", use: stopPeek };
      return up ? role.busy?.() ?? null : null;
    },
    /** 上では、この役目がプロペラの飛び立ちの代わりになる（上からは飛べない）。 */
    get action() {
      if (!up || up.peek || up.away) return null;
      return role.action();
    },
    get shot() {
      if (!up) return null;
      if (up.peek) {
        // 手すりや小屋が映り込まないよう、見る向きの側の縁の外から見る
        const eye = around(center, view.yaw + Math.PI, DECK_RADIUS + 0.3);
        const reach = SCOPE_ARM * Math.cos(view.pitch);
        return {
          focus: { x: eye.x - Math.sin(view.yaw) * reach, y: height + 1.4 - SCOPE_ARM * Math.sin(view.pitch), z: eye.z - Math.cos(view.yaw) * reach },
          distance: SCOPE_ARM,
        };
      }
      const { x, y, z } = up.away ? { x: up.away.x, y: up.away.height, z: up.away.z } : town.leader.position;
      return { focus: { x, y: y + 0.75, z }, distance: view.distance };
    },
    /** 上の仲間は、呼んでいなくても、その場で待つ。 */
    drive: (character) => (up && character !== town.leader ? { direction: { x: 0, z: 0 } } : null),
    close: stopPeek,
  };
}
