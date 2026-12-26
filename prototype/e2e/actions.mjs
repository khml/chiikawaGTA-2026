// どの確認からも同じ物を使う、画面の操作。押し方や待ち方を直すときは、ここだけを直す。

import { LEVELS } from "../src/quality.ts";

// タッチは、画面の更新に合わせて少し遅れてクリックになる
const SETTLE = 80;
/** 町の眺めで描いてよい三角形の数。エリアを分ける前の草原の平均の1.2倍。 */
export const SCENE_LIMIT = 745_774 * 1.2;
const STICK_REACH = 90;

export function createActions({ adv, check, cmd, down, draw, ev, middleOf, phone, photos, shot, tap, up, wait }) {
  /**
   * 描く量を数えるだけなら、粗い絵で足りる。三角形と描画の数は、画面の細かさで変わらない。
   * GPUのない環境では、細かい絵1枚に1秒以上かかる。写真を撮るときは、細かいままにする。
   */
  const rough = (level) => (photos ? level : { ...level, pixelRatio: 0.1 });

  /** 指を動かす。points は [番号, x, y] の並び。続けて何度も送る操作は、settle を 0 にして待ちを省く。 */
  const touch = async (type, points, settle = SETTLE) => {
    await cmd("Input.dispatchTouchEvent", { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
    if (settle) await wait(settle);
  };

  const mouse = (type, x, y) =>
    cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", ...(type === "mouseMoved" ? { buttons: 1 } : { clickCount: 1 }) });

  /**
   * 押し方を決めて、押す操作を作る。
   * scroll は、一覧の外にある物を先に中へ送るときの位置。付けなければ、画面の外の物は押せずに不合格になる。
   * finger を付けると、PCの画面でも指で押す。advance は、押したあとに進めるゲームの時間。
   * @param {{ scroll?: "nearest" | "center", finger?: boolean, advance?: number }} [options]
   */
  const pressing = ({ scroll, finger = Boolean(phone), advance = 0 } = {}) =>
    /** @param {string | [number, number]} target 押す物か、画面の中の位置 */
    async (target, index = 0) => {
      if (scroll) await ev(`document.querySelectorAll(${JSON.stringify(target)})[${index}].scrollIntoView({ block: "${scroll}" })`);
      const [x, y] = typeof target === "string" ? await middleOf(target, index) : target;
      if (finger) {
        await touch("touchStart", [[7, x, y]], 0);
        await touch("touchEnd", [], 0);
      } else {
        await mouse("mousePressed", x, y);
        await mouse("mouseReleased", x, y);
      }
      await wait(SETTLE);
      if (advance) await adv(advance);
    };
  const press = pressing();

  /** キーを送ると画面がキーボード向けの配置になるので、先に触れてスマホの配置へ戻す。 */
  const asPhone = async (lead = 0.1) => {
    if (!phone) return;
    await ev("dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch'}))");
    if (lead) await adv(lead);
  };

  return {
    rough,
    touch,
    mouse,
    pressing,
    press,
    asPhone,

    /** 指かマウスで、押したまま動かして離す。 */
    drag: async (from, to) => {
      if (phone) {
        await touch("touchStart", [[1, ...from]]);
        await touch("touchMove", [[1, ...to]]);
        return touch("touchEnd", []);
      }
      await mouse("mousePressed", ...from);
      await mouse("mouseMoved", ...to);
      return mouse("mouseReleased", ...to);
    },

    /** 目の前の物に、行動ボタンを使う。 */
    use: async (advance = 0.5, { lead } = {}) => {
      if (phone) {
        await asPhone(lead);
        await press("#prompt");
      } else await tap("KeyE", "e");
      if (advance) await adv(advance);
    },

    /** 見る向きを決める。settle は、カメラが落ち着くまで進めるゲームの時間。 */
    look: async (yaw, pitch, distance, settle = 0) => {
      await ev(`Object.assign(game.view,{yaw:${yaw},pitch:${pitch},distance:${distance},target:null,sinceDrag:0})`);
      if (settle) await adv(settle);
    },

    /** いまの眺めを写し、描く量が上限に収まるかを見る。limit を null にすると、量は表示だけにする。 */
    scene: async (name, limit = SCENE_LIMIT) => {
      const level = LEVELS[await ev("game.quality.level")];
      await ev(`game.quality.apply(${JSON.stringify(rough(level))})`);
      await draw();
      await shot(name);
      const [triangles, calls] = await ev("[game.drawn.triangles,game.drawn.calls]");
      console.log(`  ${name}: 三角形${triangles}、描画${calls}回`);
      await ev(`game.quality.apply(${JSON.stringify(level)})`);
      if (limit !== null) check(`${name}で描く三角形が上限以内`, triangles <= limit, `${triangles}`);
    },

    /** 条件がそろうまで、ゲームの時間を step ずつ進める。そろわなければ false。 */
    until: async (condition, seconds = 150, step = 1) => {
      for (let t = 0; t < seconds; t += step) {
        if (await ev(condition)) return true;
        await adv(step);
      }
      return false;
    },

    /** ページの読み込みのように、ゲームの時間では進まない物を、実際の時間で待つ。 */
    appears: async (expression, seconds = 15) => {
      const end = Date.now() + seconds * 1000;
      while (Date.now() < end) {
        if (await ev(expression).catch(() => false)) return true;
        await wait(100);
      }
      return false;
    },

    /** W・A・S・Dのどれかの向きへ歩く。スマートフォンではスティックを倒す。reach を浅くすると走らない。 */
    walk: async (key, seconds, { reach = STICK_REACH } = {}) => {
      if (phone) {
        await asPhone();
        const [x, y] = await middleOf("#stick");
        const [dx, dy] = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0] }[key];
        await touch("touchStart", [[1, x, y]], 0);
        await touch("touchMove", [[1, x + dx * reach, y + dy * reach]]);
        await adv(seconds);
        await touch("touchEnd", []);
      } else {
        const code = `Key${key.toUpperCase()}`;
        await down(code, key);
        await adv(seconds);
        await up(code, key);
      }
      await adv(0.3);
    },
  };
}
