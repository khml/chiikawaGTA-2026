import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { FURNITURE } from "../src/decor.ts";
import { createFriendship, FRIEND_LEVELS, GAINS, RESTS } from "../src/friendship.ts";
import { resolvePosition } from "../src/movement.ts";
import { openWater } from "../src/sea.ts";
import { createStories, FINALE, LOG_SPOT, needOf, OWNERS, REWARDS, SHOP, STEPS, TALK_REACH, TALK_SPOTS, UNLOCK } from "../src/stories.ts";
import { LETTERS, PICNIC_WORDS, STORY_TEXT } from "../src/story-text.ts";
import { createWorld } from "../src/world.js";

const memory = (value = null) => {
  let kept = value && JSON.stringify(value);
  return { read: () => JSON.parse(kept ?? "null"), write: (next) => (kept = JSON.stringify(next)) };
};

/** いまの段階を、画面を使わずに済ませる。 */
function play(stories, who) {
  const step = stories.step(who);
  if (!step.spots) return stories.advance(who);
  let result;
  for (const { key } of step.spots.slice(0, needOf(step))) result = stories.mark(who, key);
  return result;
}

function chapter(stories, who) {
  stories.friendship.add(who, "gift", 10);
  assert.ok(stories.start(who), who);
  for (let i = 0; stories.progress(who); i++) {
    assert.ok(i < 9, `${who}の話が終わらない`);
    play(stories, who);
  }
}

const tellAll = (stories) => OWNERS.forEach((who) => [0, 1, 2].forEach(() => chapter(stories, who)));

test("仲良し度は、話しかける、好きな物を渡す、依頼を終えると上がり、下がらない", () => {
  const friendship = createFriendship();
  friendship.requests("cook", 3);
  assert.equal(friendship.points("cook"), 0, "数え始める前の回数は足さない");
  friendship.greet("cook", "talk", 0);
  friendship.greet("cook", "gift", 0);
  friendship.requests("cook", 4);
  assert.equal(friendship.points("cook"), GAINS.talk + GAINS.gift + GAINS.request);
  const before = friendship.points("cook");
  friendship.add("cook", "talk", -5);
  friendship.requests("cook", 0);
  assert.equal(friendship.points("cook"), before);
  assert.ok(Object.values(GAINS).every((gain) => gain > 0));
});

test("続けて話しかけたり渡したりしても、間をおくまでは数えない", () => {
  const friendship = createFriendship();
  assert.ok(friendship.greet("cook", "talk", 0));
  assert.ok(!friendship.greet("cook", "talk", RESTS.talk - 1));
  assert.ok(friendship.greet("explorer", "talk", 1), "ほかの人は数える");
  assert.ok(friendship.greet("cook", "talk", RESTS.talk));
});

test("壊れた記録は、仲良し度0と話の最初から始める", () => {
  const stories = createStories(memory({ done: { cook: 99, gourmet: -1, picnic: "x" }, open: { gourmet: { step: 50, got: ["zzz"] }, picnic: { step: 0 } }, friendship: { points: { cook: "many" } }, focus: 3 }));
  assert.equal(stories.told("cook"), 3);
  assert.equal(stories.told("gourmet"), 0);
  assert.equal(stories.progress(FINALE), null);
  assert.equal(stories.friendship.points("cook"), 0);
  assert.equal(stories.focus, null);
});

test("1話はすぐ聞け、2話と3話は仲良し度が届くまで始まらない", () => {
  const stories = createStories(memory());
  for (const who of OWNERS) assert.equal(stories.status(who), "ready");
  stories.start("cook");
  while (stories.progress("cook")) play(stories, "cook");
  assert.equal(stories.status("cook"), "waiting");
  assert.ok(!stories.start("cook"));
  assert.equal(stories.short("cook"), UNLOCK[1] - GAINS.story);
  stories.friendship.add("cook", "gift", 1);
  assert.equal(stories.status("cook"), "ready");
  assert.ok(FRIEND_LEVELS.at(-1).points <= UNLOCK[2]);
});

test("最後の話は、4人の話がすべて終わるまで始まらない", () => {
  const stories = createStories(memory());
  for (const who of OWNERS.slice(0, 3)) [0, 1, 2].forEach(() => chapter(stories, who));
  [0, 1].forEach(() => chapter(stories, "explorer"));
  assert.equal(stories.status(FINALE), "locked");
  assert.ok(!stories.start(FINALE));
  chapter(stories, "explorer");
  assert.equal(stories.status(FINALE), "ready");
});

test("4人の話と最後の話は、どれも最後まで終えられ、お礼がそろう", () => {
  const stories = createStories(memory());
  tellAll(stories);
  assert.ok(stories.start(FINALE));
  while (stories.progress(FINALE)) play(stories, FINALE);
  assert.equal(stories.status(FINALE), "complete");
  assert.deepEqual(stories.rewards, [...OWNERS, FINALE].map((who) => REWARDS[who]));
  for (const id of Object.values(REWARDS)) {
    assert.equal(FURNITURE.find((item) => item.id === id)?.price, undefined, id);
  }
});

test("途中で開き直しても、拾った物と段階と仲良し度から続く", () => {
  const drawer = memory();
  const before = createStories(drawer);
  before.start("cook");
  before.mark("cook", "p2");
  before.start("bookseller");
  before.writer = "うさぎ";
  const after = createStories(drawer);
  assert.deepEqual(after.progress("cook").got, ["p2"]);
  assert.equal(after.focus, "bookseller");
  assert.equal(after.writer, "うさぎ");
  assert.equal(after.mark("cook", "p2"), null, "同じ物は2回数えない");
  after.mark("cook", "p1");
  assert.equal(after.mark("cook", "p3"), "step");
  assert.equal(createStories(drawer).step("cook").to, "cook");
});

test("冷めたスープは、料理番の所へ戻って受け取り直す", () => {
  const stories = createStories(memory());
  [0, 1].forEach(() => chapter(stories, "cook"));
  stories.friendship.add("cook", "gift", 10);
  stories.start("cook");
  stories.advance("cook");
  assert.ok(stories.step("cook").limit > 0);
  stories.back("cook");
  assert.deepEqual([stories.step("cook").to, stories.step("cook").limit], ["cook", undefined]);
});

test("話の場所は、どれも歩くか泳いで届く", () => {
  const world = createWorld(Object.values(AREAS));
  const spots = [...Object.values(TALK_SPOTS), LOG_SPOT,
    ...Object.values(STEPS).flatMap((chapters) => chapters.flat().flatMap((step) => step.spots ?? []))];
  for (const spot of spots) {
    const area = world.areas.find(({ id }) => id === spot.area);
    const at = { x: area.center.x + spot.x, z: area.center.z + spot.z };
    const stood = resolvePosition(at, openWater(area.obstacles, "swim"), world.bounds, 0.35);
    assert.ok(Math.hypot(stood.x - at.x, stood.z - at.z) < 0.6, `${spot.area} ${spot.key}`);
  }
});

test("立て札の上は、依頼を始める場所から離れている", () => {
  const world = createWorld(Object.values(AREAS));
  const starts = world.areas.flatMap(({ missions }) => missions.map(({ start }) => start));
  for (const spot of Object.values(TALK_SPOTS)) {
    const area = world.areas.find(({ id }) => id === spot.area);
    for (const start of starts) {
      assert.ok(Math.hypot(area.center.x + spot.x - start.x, area.center.z + spot.z - start.z) > 1.8, spot.key);
    }
  }
});

test("停めた車のドアの前では、立て札の「おはなし」が出ない", () => {
  const world = createWorld(Object.values(AREAS));
  // car.js の exits() のうち、乗り降りに使う左右のドア
  const doors = world.areas.flatMap(({ parking }) => parking.flatMap(({ x, z, heading }) =>
    [1.5, -1.5].map((side) => ({
      x: x + Math.cos(heading) * side + Math.sin(heading) * 0.3, z: z - Math.sin(heading) * side + Math.cos(heading) * 0.3,
    }))));
  for (const spot of Object.values(TALK_SPOTS)) {
    const area = world.areas.find(({ id }) => id === spot.area);
    for (const door of doors) {
      assert.ok(Math.hypot(area.center.x + spot.x - door.x, area.center.z + spot.z - door.z) > TALK_REACH, spot.key);
    }
  }
});

test("どの段階にも案内があり、せりふと手紙は1つ40文字まで", () => {
  const lines = [...Object.values(PICNIC_WORDS), ...Object.values(LETTERS).flat()];
  for (const [who, chapters] of Object.entries(STEPS)) {
    assert.equal(STORY_TEXT[who].length, chapters.length, who);
    chapters.forEach((steps, i) => {
      const text = STORY_TEXT[who][i];
      assert.equal(text.steps.length, steps.length, `${who} ${i + 1}話`);
      lines.push(...text.intro);
      steps.forEach((step, j) => {
        const words = text.steps[j];
        assert.ok(words.goal, `${who} ${i + 1}話`);
        lines.push(...(words.lines ?? []), ...Object.values(words.notes ?? {}));
        for (const { key } of step.spots ?? []) {
          if (step.type === "visit" && !words.lines && !step.open) assert.ok(words.notes?.[key] ?? words.got, `${who} ${key}`);
        }
      });
    });
  }
  for (const line of lines) assert.ok([...line.replace(/^[a-z]+:/, "")].length <= 40, line);
});

const afterPicnic = () => ({ done: { cook: 3, gourmet: 3, bookseller: 3, explorer: 3, picnic: 1 } });
const finishOpen = (stories, who) => {
  assert.ok(stories.start(who), who);
  for (let i = 0; stories.progress(who); i++) {
    assert.ok(i < 9, `${who}の話が終わらない`);
    play(stories, who);
  }
};

test("その後の話は、よるのピクニックを終えるまで出ない", () => {
  const stories = createStories(memory());
  tellAll(stories);
  stories.friendship.add("cook", "gift", 10);
  assert.equal(stories.status("cook"), "complete");
  assert.ok(!stories.start("cook"));
  assert.equal(stories.status(SHOP), "locked");
});

test("ピクニックまで終えた古い記録は、手紙とお礼を残したまま、仲良し度を問わず次の話を聞ける", () => {
  const stories = createStories(memory(afterPicnic()));
  for (const who of OWNERS) {
    assert.equal(stories.status(who), "ready");
    assert.equal(stories.told(who), 3);
  }
  assert.ok([...OWNERS, FINALE].every(stories.lettered));
  assert.deepEqual(stories.rewards, [...OWNERS, FINALE].map((who) => REWARDS[who]));
  finishOpen(stories, "cook");
  assert.ok(stories.lettered("cook"), "話の途中でも手紙は読める");
});

test("まるた屋は、8話をすべて聞くまで始まらず、終えると看板と4人の手紙がそろう", () => {
  const drawer = memory(afterPicnic());
  const stories = createStories(drawer);
  for (const who of OWNERS) finishOpen(stories, who);
  assert.equal(stories.status("explorer"), "ready");
  assert.equal(stories.status(SHOP), "locked");
  for (const who of OWNERS) finishOpen(stories, who);
  assert.equal(stories.status(SHOP), "ready");
  finishOpen(stories, SHOP);
  assert.equal(stories.status(SHOP), "complete");
  assert.deepEqual(stories.rewards, Object.values(REWARDS));
  assert.ok(LETTERS[SHOP].length >= 3);
  assert.equal(createStories(drawer).told(SHOP), 1);
});

test("看板の色とお店の段階は、開き直しても残り、知らない色は使わない", () => {
  const drawer = memory({ done: { cook: 5, gourmet: 5, bookseller: 5, explorer: 5, picnic: 1 } });
  const stories = createStories(drawer);
  stories.start(SHOP);
  play(stories, SHOP);
  stories.mark(SHOP, "desk");
  stories.sign = "blue";
  stories.sign = "rainbow";
  const after = createStories(drawer);
  assert.equal(after.sign, "blue");
  assert.deepEqual(after.progress(SHOP).got, ["desk"]);
});

test("順番の合わない記録は、手前の話からになる", () => {
  const stories = createStories(memory({ done: { cook: 5, maruta: 1 } }));
  assert.equal(stories.told("cook"), 3);
  assert.equal(stories.told(SHOP), 0);
});
