// 路地や隠れた場所を歩いて見つけたら残し、お礼を渡す。一覧は図鑑の画面の中に出す。
import { ALLEY_PITCH, FIND_RADIUS, inAlley, NOOKS } from "../areas/meadow/nooks.ts";
import { FURNITURE } from "../decor.ts";
import { openDrawer } from "../drawer.ts";
import { NookBook } from "../nook-book.ts";
import { element } from "../sheet.js";

// 町の知らせが消えるまで
const TOAST_SECONDS = 3.2;

export function create(town) {
  const book = new NookBook(openDrawer(town.storage, "nooks"));
  const messages = [];
  let quiet = 0;

  function reward() {
    for (const { count, gift } of book.dueRewards(town.shop.owned)) {
      town.shop.receive(gift);
      town.save();
      const { name } = FURNITURE.find(({ id }) => id === gift);
      messages.push(`${count}か所見つけた！ お礼の「${name}」をもらったよ`);
    }
  }
  reward();

  // 路地に入る前の上下の角度。路地の外では null
  let usualPitch = null;
  let raised = null;

  /** 路地では視点を上げ、出たら戻す。途中で利用者が上下を変えたら、その向きに任せる。 */
  function tilt(dt) {
    const { view, leader } = town;
    const inside = !town.driving && inAlley(leader.position);
    if (inside && usualPitch === null) {
      usualPitch = view.pitch;
      raised = view.pitch;
    }
    if (usualPitch === null) return;
    const touched = view.pitch !== raised;
    const goal = inside ? Math.max(usualPitch, ALLEY_PITCH) : usualPitch;
    if (!touched) view.pitch = raised = view.pitch + (goal - view.pitch) * (1 - Math.exp(-5 * dt));
    if (!inside && (touched || Math.abs(view.pitch - goal) < 0.01)) usualPitch = null;
  }

  /** 操作中の子が、歩いて着いた場所。車や空からは、路地を歩いたことにならない。 */
  function arrived() {
    const { leader, driving } = town;
    if (driving || leader.flying) return null;
    const { x, z } = leader.position;
    return NOOKS.find((nook) => !book.found.has(nook.id) && Math.hypot(nook.x - x, nook.z - z) < FIND_RADIUS) ?? null;
  }

  return {
    id: "nooks",
    book,
    /** 一覧を parent に描く。まだの場所は、手がかりだけを出す。 */
    render(parent) {
      const next = book.nextReward;
      const count = `${book.found.size} / ${NOOKS.length}か所`;
      element("p", next ? `${count}（${next.count}か所でお礼）` : `${count}。ぜんぶ見つけた！`, parent);
      element("p", "車を降りて、歩いて探してみよう", parent);
      const list = element("ul", "", parent, { className: "nooks" });
      for (const { id, name, word, hint } of NOOKS) {
        const found = book.found.has(id);
        const card = element("li", "", list, { className: found ? "" : "unknown" });
        element("b", found ? name : "？？？", card);
        element("small", found ? word : `手がかり：${hint}`, card);
      }
    },
    step(dt, { indoors, paused }) {
      if (paused || indoors) return;
      tilt(dt);
      const nook = arrived();
      if (nook && book.add(nook.id)) {
        messages.push(`「${nook.name}」を見つけた！ ${nook.word}`);
        reward();
      }
      quiet -= dt;
      if (quiet > 0 || !messages.length) return;
      town.say(messages.shift());
      quiet = TOAST_SECONDS;
    },
  };
}
