// 町の住人の続きのある話。町の立て札と落とし物、会話と手紙の画面、最後のピクニックを受け持つ。
// 進み方は stories.js、仲良し度は friendship.js が決める。
import { SONGS, scoreOf } from "../areas/festival/concert.ts";
import { FURNITURE } from "../decor.ts";
import { openDrawer } from "../drawer.ts";
import { FAVORITES, FRIEND_LEVELS, GIFT_PRICE } from "../friendship.ts";
import { createMusic } from "../music.ts";
import { KITCHEN_TITLE } from "../notice-board.ts";
import { createFireworks, createFlame, createStoryThing } from "../props/story-things.js";
import { createSheet, element } from "../sheet.js";
import { createStories, FINALE, LOG_SPOT, needOf, OWNERS, STEPS, TALK_REACH, TALK_SPOTS } from "../stories.ts";
import { LETTERS, NAMES, PICNIC_WORDS, STORY_TEXT, TITLES } from "../story-text.ts";
import { VILLAGER_LOOKS } from "../villagers.ts";
import { createBubble, VillagerView } from "../villager-view.js";

const PICKUP = 1.1;
const EXAMINE = 1.3;
/** 立て札の輪の内側では、後ろの住人の依頼より「おはなし」を選ぶ。 */
const ON_SPOT = 0.6;
/** 家の机のそばで、手紙を読む。 */
const DESK = { x: 0, z: -0.5, reach: 1.5 };
const DIRECTIONS = ["北", "北東", "東", "南東", "南", "南西", "西", "北西"];
const CONCERT = "演奏会";

/** ピクニックで4人が並ぶ場所（草原の座標）。 */
const SEATS = { cook: [-4.6, 4.8], gourmet: [-3.6, 3.9], bookseller: [-1.8, 4.2], explorer: [-0.8, 5.6] };
const PICNIC_SHOT = { x: -2.6, y: 0.8, z: 5.6 };
// 南の正面から映すと、道に停めた車が手前にかぶるので、少し西から映す
const PICNIC_VIEW = { yaw: -0.55, pitch: 0.44, distance: 5.8 };
// 縦長の画面は横が狭く、同じ距離だと端の2人が切れる
const PICNIC_TALL = { yaw: -0.55, pitch: 0.62, distance: 9 };
const picnicView = () => (innerWidth < innerHeight ? PICNIC_TALL : PICNIC_VIEW);
const PICNIC_SECONDS = 19;
const WORD_FROM = 3;
const WORD_EVERY = 3.5;
const FIREWORKS_FROM = 4;

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function create(town) {
  const stories = createStories(openDrawer(town.storage, "stories"));
  const areaOf = (id) => town.areas.find((area) => area.id === id);
  // 作りかけのエリアだけで起動したときは、場所が無い
  const place = (spot) => {
    // 住人が持ち場を離れている間は、「おはなし」の場所も付いて行く
    const owner = OWNERS.find((who) => TALK_SPOTS[who] === spot);
    const moved = owner && town.features.get("routine")?.signOf(owner);
    if (moved) return moved;
    const { area, x, z } = spot;
    const center = areaOf(area)?.center;
    return center ? { x: center.x + x, z: center.z + z } : { x: 1e6, z: 1e6 };
  };
  const me = () => town.leader.position;
  const dark = () => town.night >= 0.5;

  /* ---- 画面 ---- */
  let pending = null;
  const sheet = createSheet({
    id: "stories",
    title: "おはなし",
    onClose: () => {
      const then = pending;
      pending = null;
      then?.();
    },
  });

  const button = (text, parent, action, props = {}) => {
    const item = element("button", text, parent, { type: "button", ...props });
    item.addEventListener("click", action);
    return item;
  };
  const page = (title) => {
    sheet.body.replaceChildren();
    const stack = element("div", "", null, { className: "stack" });
    sheet.show(title);
    return stack;
  };

  const speakerOf = (line, owner) => {
    const [, who, words] = line.match(/^(cook|gourmet|bookseller|explorer|me|note):(.*)$/) ?? [null, owner, line];
    const name = who === "me" ? stories.writer ?? town.leader.name : who === "note" || who === FINALE ? "" : NAMES[who];
    return { name, words };
  };

  /** 会話を1行ずつ出す。読み飛ばしても閉じても、then は1回だけ呼ぶ。 */
  function converse(owner, lines, then = null) {
    pending = then;
    const show = (i) => {
      const stack = page(TITLES[owner]);
      const { name, words } = speakerOf(lines[i], owner);
      if (name) element("b", name, sheet.body);
      element("p", words, sheet.body, { className: "line" });
      element("small", `${i + 1} / ${lines.length}`, sheet.body);
      const row = element("div", "", sheet.body, { className: "row" });
      const last = i === lines.length - 1;
      if (!last) button("とばす", row, sheet.hide).dataset.story = "skip";
      const next = button(last ? "わかった" : "つぎへ", row, () => (last ? sheet.hide() : show(i + 1)));
      next.dataset.story = "next";
      next.focus({ preventScroll: true });
      sheet.body.append(stack);
    };
    show(0);
  }

  const stars = (who) => "★".repeat(stories.friendship.level(who) + 1) + "☆".repeat(FRIEND_LEVELS.length - 1 - stories.friendship.level(who));
  const chapterOf = (who) => STORY_TEXT[who][stories.progress(who) ? stories.told(who) : Math.max(0, stories.told(who) - 1)];
  const textOf = (who) => STORY_TEXT[who][stories.told(who)].steps[stories.progress(who).step];

  /** 町の人の、いまの様子。掲示板と一覧で同じ言葉を使う。 */
  function stateOf(who) {
    switch (stories.status(who)) {
      case "active": return textOf(who).goal;
      case "ready": return who === FINALE ? "4人の話がそろった" : "次の話が聞ける！";
      case "waiting": return `仲良くなると次の話（あと${stories.short(who)}）`;
      case "complete": return "おしまい";
      default: return "4人の話が終わると始まる";
    }
  }

  function residentPage(who) {
    const stack = page(NAMES[who]);
    element("small", `仲良し度 ${stars(who)} ${FRIEND_LEVELS[stories.friendship.level(who)].name}`, sheet.body);
    for (const owner of [...OWNERS, FINALE]) {
      const step = stories.step(owner);
      if (step?.type === "talk" && step.to === who) {
        const words = textOf(owner);
        button(words.label ?? "話を伝える", stack, () => report(owner)).dataset.story = "report";
        element("small", `${TITLES[owner]}：${words.goal}`, stack);
      } else if (step?.type === "invite" && !stories.progress(owner).got.includes(who)) {
        const words = textOf(owner);
        button("ピクニックにさそう", stack, () => converse(FINALE, [words.notes[who]], () => finish(owner, stories.mark(owner, who))))
          .dataset.story = "invite";
      }
    }
    const status = stories.status(who);
    if (status === "ready") {
      button(stories.told(who) ? "話の続きを聞く" : "話を聞く", stack, () => begin(who)).dataset.story = "begin";
    } else if (status === "active") {
      element("p", `いま：${textOf(who).goal}`, stack);
    } else if (status === "waiting") {
      element("p", `もっと仲良くなると、続きが聞けるよ（あと${stories.short(who)}）`, stack);
      element("small", "話しかける、好きな物を渡す、依頼を終えると仲良くなる", stack);
    } else element("p", "この話はおしまい。手紙はおうちで読めるよ", stack);
    const money = town.wallet.money;
    button(`${FAVORITES[who]}を渡す（${GIFT_PRICE}円）`, stack, () => give(who), { disabled: money < GIFT_PRICE }).dataset.story = "gift";
    if (stories.told(who) || stories.progress(who)) button("これまでの話を読む", stack, () => historyPage(who)).dataset.story = "history";
    sheet.body.append(stack);
  }

  function talkTo(who) {
    stories.friendship.greet(who, "talk", clock);
    stories.save();
    residentPage(who);
  }

  function give(who) {
    if (town.wallet.money < GIFT_PRICE) return;
    if (!stories.friendship.greet(who, "gift", clock)) return town.say("さっき渡したばかり。少し待ってね");
    town.wallet.money -= GIFT_PRICE;
    town.save();
    stories.save();
    town.say(`${NAMES[who]}に${FAVORITES[who]}を渡した！ 仲良し度が上がったよ`);
    residentPage(who);
  }

  function begin(who) {
    if (!stories.start(who)) return;
    converse(who, chapterOf(who).intro, () => town.say(`次は：${textOf(who).goal}`));
  }

  /** talk の段階を、相手の住人の前で進める。 */
  function report(owner) {
    const step = stories.step(owner);
    const words = textOf(owner);
    if (step.photo && !town.album.list.length) {
      sheet.hide();
      return town.say(words.need);
    }
    if (step.photo) stories.writer = town.leader.name;
    converse(owner, words.lines, () => finish(owner, stories.advance(owner)));
  }

  /** 段階や話が進んだあとの、知らせとお礼。 */
  function finish(owner, result) {
    if (result === "got" || !result) return;
    soup = null;
    if (result === "step") return town.say(`次は：${textOf(owner).goal}`);
    const reward = stories.rewards.find((id) => !town.shop.owned.has(id));
    if (!reward) return town.say(`「${chapterOf(owner).title}」おしまい。続きは仲良くなってから`);
    town.shop.receive(reward);
    town.save();
    town.say(`手紙と「${FURNITURE.find(({ id }) => id === reward).name}」をもらったよ。おうちで読めるよ`);
  }

  function transcript(who, index) {
    const chapter = STORY_TEXT[who][index];
    const passed = index < stories.told(who) ? chapter.steps.length : stories.progress(who).step;
    const lines = chapter.steps.slice(0, passed)
      .flatMap((step) => (who === FINALE ? Object.values(step.notes ?? {}) : step.lines ?? []));
    const ending = who === FINALE && stories.told(FINALE) ? OWNERS.map((owner) => `${owner}:${PICNIC_WORDS[owner]}`) : [];
    return [...chapter.intro, ...lines, ...ending];
  }

  function historyPage(who) {
    const stack = page(`${TITLES[who]}の記録`);
    const count = stories.told(who) + (stories.progress(who) ? 1 : 0);
    for (let i = 0; i < count; i++) {
      button(`${i + 1}. ${STORY_TEXT[who][i].title}`, stack, () => readPage(who, i)).dataset.story = `read-${i}`;
    }
    button("もどる", stack, overview).dataset.story = "back";
    sheet.body.append(stack);
  }

  function readPage(who, index) {
    const stack = page(STORY_TEXT[who][index].title);
    for (const line of transcript(who, index)) {
      const { name, words } = speakerOf(line, who);
      element("p", name ? `${name}「${words}」` : words, sheet.body);
    }
    button("もどる", stack, () => historyPage(who)).dataset.story = "back";
    sheet.body.append(stack);
  }

  const lettersOf = () => [...OWNERS, FINALE].filter((who) => stories.told(who) === STEPS[who].length);
  const letterName = (who) => (who === FINALE ? "みんなの手紙" : `${NAMES[who]}の手紙`);

  function letterPage(who) {
    const stack = page(letterName(who));
    for (const line of LETTERS[who]) element("p", line, sheet.body, { className: "line" });
    button("もどる", stack, lettersPage).dataset.story = "back";
    sheet.body.append(stack);
  }

  function lettersPage() {
    const stack = page("手紙");
    for (const who of lettersOf()) button(letterName(who), stack, () => letterPage(who)).dataset.letter = who;
    button("話の記録を見る", stack, overview).dataset.story = "back";
    sheet.body.append(stack);
  }

  function overview() {
    const stack = page("おはなし");
    for (const who of [...OWNERS, FINALE]) {
      if (stories.status(who) === "locked") continue;
      const box = element("div", "", stack);
      element("b", `${who === FINALE ? "" : `${NAMES[who]}：`}${TITLES[who]}`, box);
      element("small", stateOf(who), box);
      const row = element("div", "", box, { className: "row" });
      if (stories.progress(who)) {
        button("追う", row, () => {
          stories.follow(who);
          sheet.hide();
        }, { ariaPressed: String(stories.focus === who) }).dataset.follow = who;
      }
      if (stories.told(who) || stories.progress(who)) button("読み返す", row, () => historyPage(who)).dataset.history = who;
      if (!row.childElementCount) row.remove();
    }
    if (lettersOf().length) button("手紙を読む", stack, lettersPage).dataset.story = "letters";
    sheet.body.append(stack);
  }

  const openList = () => {
    if (town.driving || town.concert || town.features.busy || (town.occupied && !town.board.active)) {
      return town.say("いまは、おはなしを開けないよ");
    }
    overview();
  };
  town.addMenu("おはなし", openList);

  /* ---- 依頼の表示の下に出す、話の1行 ---- */
  const chip = element("button", "", document.getElementById("left"), { id: "story-chip", type: "button", className: "panel", hidden: true });
  chip.addEventListener("click", openList);

  /* ---- 掲示板 ---- */
  town.notice.addRows((list) => {
    element("li", "続きのある住人", list, { className: "area" });
    for (const who of [...OWNERS, FINALE]) {
      if (["locked", "complete"].includes(stories.status(who))) continue;
      const words = element("div", "", element("li", "", list, { className: "story-row" }));
      const doing = town.features.get("routine")?.stateOf(who)?.doing;
      element("b", who === FINALE ? TITLES[who] : `${NAMES[who]}（${[areaOf(TALK_SPOTS[who].area)?.name, doing].filter(Boolean).join("・")}）`, words);
      element("small", stateOf(who), words);
    }
  });

  /* ---- 町の立て札と、落とし物 ---- */
  const signs = OWNERS.map((who) => {
    const spot = place(TALK_SPOTS[who]);
    const object = createStoryThing("post");
    object.position.set(spot.x, 0, spot.z);
    const bubble = createBubble();
    bubble.sprite.position.y = 1.05;
    object.add(bubble.sprite);
    town.scene.add(object);
    return { who, spot, object, bubble };
  });

  /** 話を進める相手がいる住人。 */
  function calling(who) {
    if (stories.status(who) === "ready") return true;
    return [...OWNERS, FINALE].some((owner) => {
      const step = stories.step(owner);
      return (step?.type === "talk" && step.to === who)
        || (step?.type === "invite" && !stories.progress(owner).got.includes(who));
    });
  }

  /** いま町に置く物。key は置き直しの見分けに使う。 */
  function wanted() {
    const list = [];
    for (const who of [...OWNERS, FINALE]) {
      const step = stories.step(who);
      if (!step?.thing || (step.type === "collect" && step.night && !dark())) continue;
      for (const spot of step.spots) {
        const got = stories.progress(who).got.includes(spot.key);
        // ともした灯りは残す。ほかの落とし物は、拾うと無くなる
        if (got && step.thing !== "lantern") continue;
        list.push({ key: `${who}:${spot.key}:${got}`, spot, kind: step.thing, lit: got });
      }
    }
    // 灯りをともしたあとは、ピクニックを開くまでと、夜の丸太のまわりに置く
    const lit = stories.step(FINALE)?.open || (stories.told(FINALE) && dark());
    if (lit) for (const spot of STEPS.picnic[0][1].spots) list.push({ key: `lit:${spot.key}`, spot, kind: "lantern", lit: true });
    return list;
  }

  const things = new Map();
  function arrange() {
    const list = wanted();
    for (const [key, object] of things) {
      if (list.some((item) => item.key === key)) continue;
      town.scene.remove(object);
      things.delete(key);
    }
    for (const { key, spot, kind, lit } of list) {
      if (things.has(key)) continue;
      const object = createStoryThing(kind, "#2fae6b");
      if (lit) object.add(createFlame());
      const { x, z } = place(spot);
      object.position.set(x, 0, z);
      town.scene.add(object);
      things.set(key, object);
    }
  }

  /* ---- 町の時間 ---- */
  let clock = 0;
  let soup = null;

  const requestTotal = (who) => {
    const titles = town.boards.flatMap((board) => board.offers.get(who)?.list.map(({ title }) => title) ?? []);
    if (who === "cook") titles.push(KITCHEN_TITLE);
    return titles.reduce((sum, title) => sum + (town.wallet.done?.[title] ?? 0), 0);
  };
  const remaining = (who) => {
    const step = stories.step(who);
    if (step.type === "talk") return [TALK_SPOTS[step.to]];
    return (step.spots ?? []).filter(({ key }) => !stories.progress(who).got.includes(key));
  };

  function collectAround() {
    for (const who of [...OWNERS, FINALE]) {
      const step = stories.step(who);
      if (step?.type !== "collect" || (step.night && !dark())) continue;
      const spot = remaining(who).find((s) => gap(place(s), me()) < PICKUP + (town.shop.effect.reach ?? 0));
      if (!spot) continue;
      const words = textOf(who);
      const left = needOf(step) - stories.progress(who).got.length - 1;
      const result = stories.mark(who, spot.key);
      if (result === "got") town.say(`${words.got} あと${left}`);
      else {
        finish(who, result);
        town.say(`${words.got} 次は：${textOf(who).goal}`);
      }
    }
  }

  function watchConcert() {
    for (const who of OWNERS) {
      if (stories.step(who)?.type !== "concert") continue;
      const played = town.wallet.done?.[CONCERT] ?? 0;
      const { base } = stories.progress(who);
      if (!base) stories.baseline(who, played);
      else if (played >= base && !town.occupied) converse(who, textOf(who).lines, () => finish(who, stories.advance(who)));
    }
  }

  function watchSoup(dt) {
    const step = stories.step("cook");
    if (!step?.limit) return void (soup = null);
    soup = (soup ?? step.limit) - dt;
    if (soup > 0) return;
    soup = null;
    stories.back("cook");
    town.say("スープが冷めちゃった。料理番に温め直してもらおう");
  }

  function goalOf(who) {
    const step = stories.step(who);
    const words = textOf(who);
    if (step.night && !dark()) return `${words.goal}。夜になったら（「よる」で夜へ）`;
    if (step.together && !town.together) return `${words.goal}。まず仲間を呼ぼう`;
    let text = words.goal;
    if (step.spots && needOf(step) > 1) text += ` ${stories.progress(who).got.length}/${needOf(step)}`;
    if (soup !== null && who === "cook") text += `（あと${Math.ceil(soup)}秒）`;
    const spots = remaining(who).map(place);
    if (!spots.length) return text;
    const near = spots.sort((a, b) => gap(a, me()) - gap(b, me()))[0];
    const far = Math.round(gap(near, me()));
    if (!step.hidden) return `${text}（${far}m）`;
    const turn = Math.atan2(near.x - me().x, me().z - near.z) / (Math.PI / 4);
    return `${text}。針は${DIRECTIONS[(Math.round(turn) + 8) % 8]}（${far}m）`;
  }

  function show() {
    const who = stories.focus;
    chip.hidden = !who || town.board.active || town.concert || Boolean(picnic);
    if (!chip.hidden) {
      const text = `${NAMES[who]}の話：${goalOf(who)}`;
      if (chip.textContent !== text) chip.textContent = text;
    }
    const pins = OWNERS.filter(calling).map((o) => ({ ...place(TALK_SPOTS[o]), color: "#ff8a3d", size: 8 }));
    if (who && !stories.step(who).hidden && stories.step(who).type !== "talk") {
      pins.push(...remaining(who).map((spot) => ({ ...place(spot), color: "#2fae6b", size: 7 })));
    }
    town.minimap.pins = pins;
    for (const sign of signs) {
      sign.spot = place(TALK_SPOTS[sign.who]);
      sign.object.position.set(sign.spot.x, 0, sign.spot.z);
      const away = gap(sign.spot, me());
      const resident = town.features.get("routine")?.stateOf(sign.who);
      sign.object.visible = away < 45 && !resident?.asleep && !resident?.walking;
      sign.bubble.say(picnic ? null : calling(sign.who) && away < 25 ? "！おはなし" : away < 4 ? "おはなし" : null);
    }
  }

  /* ---- よるのピクニック ---- */
  let picnic = null;
  let cast = null;
  const fireworks = createFireworks(town.scene);
  const tune = scoreOf(SONGS[0]).notes;

  /** 持ち場の姿を、丸太のそばにもう1組作る。持ち場の住人を動かすと、遠いエリアの見た目が追いつかない。 */
  function guests() {
    cast ??= OWNERS.map((who) => {
      const [x, z] = SEATS[who];
      const at = place({ area: "meadow", x, z });
      const state = { who, ...at, heading: picnicView().yaw, moving: false, height: 0, talks: 0, greeting: 0, post: {} };
      return new VillagerView(state, town.villagerModels[VILLAGER_LOOKS.indexOf(who)], 0, []);
    });
    return cast;
  }
  const atPost = (visible) => town.views.find(({ area }) => area.id === "meadow")?.people
    .filter(({ state }) => OWNERS.includes(state.who)).forEach(({ object, state }) => (object.visible = visible && !state.asleep));

  function openPicnic() {
    picnic = { time: 0, music: createMusic(town.audio, tune) };
    for (const guest of guests()) town.scene.add(guest.object);
    atPost(false);
    Object.assign(town.view, { yaw: picnicView().yaw, pitch: picnicView().pitch, sinceDrag: 0 });
    town.say("ピクニックの始まり！ みんなでいただきます");
  }

  function closePicnic() {
    if (!picnic) return;
    picnic.music.stop();
    picnic = null;
    for (const guest of cast) guest.object.removeFromParent();
    atPost(true);
    fireworks.hide();
    if (!stories.step(FINALE)?.open) return town.say("また開こうね");
    converse(FINALE, OWNERS.map((who) => `${who}:${PICNIC_WORDS[who]}`), () => finish(FINALE, stories.advance(FINALE)));
  }

  function stepPicnic(dt) {
    picnic.time += dt;
    picnic.music.schedule(picnic.time);
    const speaker = Math.floor((picnic.time - WORD_FROM) / WORD_EVERY);
    cast.forEach((guest, i) => {
      guest.state.cheer = i === speaker ? { text: PICNIC_WORDS[guest.state.who], hop: 0 } : null;
      guest.update(dt, town.night);
    });
    fireworks.show(picnic.time - FIREWORKS_FROM, place({ area: "meadow", ...PICNIC_SHOT }));
    if (picnic.time > PICNIC_SECONDS) closePicnic();
  }

  /* ---- 行動ボタン ---- */
  function examine(who, spot) {
    const step = stories.step(who);
    const words = textOf(who);
    if (step.night && !dark()) return town.say("夜になったら、また来よう。「よる」を押すと夜になるよ");
    if (step.together && !town.together) return town.say("仲間を呼んでから、いっしょにしよう");
    if (step.open) return openPicnic();
    if (words.lines) return converse(who, words.lines, () => finish(who, stories.mark(who, spot.key)));
    const result = stories.mark(who, spot.key);
    finish(who, result);
    const note = words.notes?.[spot.key] ?? words.got;
    town.say(result === "got" ? `${note}（${stories.progress(who).got.length}/${needOf(step)}）` : `${note} 次は：${textOf(who).goal}`);
  }

  function target({ x, z, indoors }) {
    const at = { x, z };
    if (indoors) {
      const away = gap(DESK, at);
      return town.indoors.room.id === "home" && lettersOf().length && away < DESK.reach
        ? { gap: away, label: "手紙を読む", use: lettersPage } : null;
    }
    if (town.concert || picnic) return null;
    const options = [];
    for (const { who, spot } of signs) {
      const away = gap(spot, at);
      // 眠っている相手は、呼び鈴で起こしてから
      if (away < TALK_REACH && !town.features.get("routine")?.stateOf(who)?.asleep) options.push({ gap: Math.max(0, away - ON_SPOT), label: `${NAMES[who]}とおはなし`, use: () => talkTo(who) });
    }
    for (const who of [...OWNERS, FINALE]) {
      const step = stories.step(who);
      if (step?.type !== "visit") continue;
      for (const spot of remaining(who)) {
        const away = gap(place(spot), at);
        if (away < EXAMINE) options.push({ gap: away / 2, label: textOf(who).label, use: () => examine(who, spot) });
      }
    }
    const log = gap(place(LOG_SPOT), at);
    if (stories.told(FINALE) && dark() && log < EXAMINE) options.push({ gap: log, label: "ピクニックを開く", use: openPicnic });
    return options.sort((a, b) => a.gap - b.gap)[0] ?? null;
  }

  // お礼の家具は持ち物の記録にあるので、そちらだけ消えても戻せるようにする
  for (const id of stories.rewards) town.shop.receive(id);

  return {
    id: "stories",
    stories,
    get celebrating() { return Boolean(picnic); },
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close: () => sheet.hide(),
    get busy() { return picnic ? { label: "おひらきにする", use: closePicnic } : null; },
    get shot() {
      return picnic ? { focus: { ...place({ area: "meadow", ...PICNIC_SHOT }), y: PICNIC_SHOT.y }, distance: picnicView().distance } : null;
    },
    target,
    step(dt, { indoors, paused }) {
      if (paused) return;
      clock += dt;
      for (const who of OWNERS) {
        if (stories.friendship.requests(who, requestTotal(who))) stories.save();
      }
      if (picnic) stepPicnic(dt);
      else {
        watchSoup(dt);
        if (!indoors && !town.driving && !town.concert) collectAround();
        watchConcert();
        if (stories.status(FINALE) === "ready" && !town.occupied && !indoors) {
          stories.start(FINALE);
          converse(FINALE, STORY_TEXT.picnic[0].intro, () => town.say(`次は：${textOf(FINALE).goal}`));
        }
      }
      arrange();
      show();
    },
  };
}
