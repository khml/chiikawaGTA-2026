// 描画に依存しない、合図と返し方の決まり。同時に同じ動きを始めないことを、ここで保証する。

export type GestureId = "wave" | "cheer" | "sit" | "dance";
interface Reply { pose: string; word: string; seconds?: number; hop?: boolean; spin?: boolean }
/** 始まる時刻の決まった返し。 */
export interface PlannedReply<Who = unknown> extends Reply { who: Who; at: number }
/** 始まりを待っている、または始まった返し。 */
interface Act { at: number; until?: number; due?: number; waited?: number; begun?: boolean }

export const GESTURES: { id: GestureId; label: string; pose: string; seconds: number }[] = [
  { id: "wave", label: "手をふる", pose: "wave", seconds: 2.5 },
  { id: "cheer", label: "よろこぶ", pose: "cheer", seconds: 2.5 },
  { id: "sit", label: "すわる", pose: "sit", seconds: 4.5 },
  { id: "dance", label: "おどる", pose: "dance", seconds: 5 },
];

/** 仲間の性格ごとの返し。delay は始めるまでの秒、spin は回りながらする。 */
export const FRIEND_REPLIES: Record<string, Record<GestureId, Reply> & { delay: number }> = {
  "ちいかわ": {
    delay: 1.4,
    wave: { pose: "wave", seconds: 2, word: "えへへ" },
    cheer: { pose: "cheer", seconds: 1.8, word: "わあい" },
    sit: { pose: "sit", seconds: 5, word: "ふう" },
    dance: { pose: "dance", seconds: 3.5, word: "こうかな" },
  },
  "ハチワレ": {
    delay: 0.8,
    wave: { pose: "wave", seconds: 2.6, word: "やっほー！" },
    cheer: { pose: "cheer", seconds: 2.4, word: "いいねえ！", hop: true },
    sit: { pose: "sit", seconds: 6, word: "ひと休みしよう" },
    dance: { pose: "dance", seconds: 4.5, word: "のってきた！" },
  },
  "うさぎ": {
    delay: 0.2,
    wave: { pose: "cheer", seconds: 1.4, word: "それっ！", hop: true },
    cheer: { pose: "cheer", seconds: 3, word: "ぴょーん！", hop: true },
    sit: { pose: "sit", seconds: 2, word: "ちょっとだけ" },
    dance: { pose: "dance", seconds: 5, word: "まわるよ！", spin: true },
  },
  "モモンガ": {
    delay: 2,
    wave: { pose: "wave", seconds: 3, word: "こっちも見て！", hop: true },
    cheer: { pose: "dance", seconds: 3, word: "ほめてもいいよ" },
    sit: { pose: "sit", seconds: 4, word: "どうぞ見ていて" },
    dance: { pose: "cheer", seconds: 4, word: "きまった！", spin: true },
  },
};

const RESIDENT_REPLIES: Record<GestureId, Reply[]> = {
  wave: [{ pose: "wave", word: "こんにちは〜" }, { pose: "cheer", word: "あら、どうも！" }, { pose: "wave", word: "元気だね" }],
  cheer: [{ pose: "cheer", word: "よかったね！" }, { pose: "wave", word: "いいことあった？" }, { pose: "cheer", word: "ばんざーい" }],
  sit: [{ pose: "sit", word: "よいしょ" }, { pose: "sit", word: "のんびりだね" }, { pose: "wave", word: "ごゆっくり" }],
  dance: [{ pose: "dance", word: "たのしそう！" }, { pose: "cheer", word: "上手だねえ" }, { pose: "dance", word: "まぜて〜" }],
};

export const MIN_GAP = 0.3;
const RESIDENT_DELAY = 1.1;
/** 道の上の仲間が、空いた所へ出るのを待つ長さ。道に沿って歩き続けると出られないので、過ぎたらその場で返す。 */
const ROAD_PATIENCE = 3;
/** 歩いている仲間が、立ち止まってから返すのを待つ長さ。これより長く待つと、何への返しか分からなくなる。 */
export const REPLY_PATIENCE = 4;

/** 早い順に並べ、前の人と MIN_GAP より近いものを後ろへずらす。 */
function spread<P extends { at: number }>(plans: P[]) {
  let last = -Infinity;
  return [...plans].sort((a, b) => a.at - b.at).map((plan) => {
    last = Math.max(plan.at, last + MIN_GAP);
    return { ...plan, at: last };
  });
}

/**
 * 合図への返しの予定。friends は仲間の名前、residents は住人を見分ける値（呼ぶ側が使う）。
 * 返りは { who, pose, word, at, seconds, hop, spin } の、始まる順の並び。
 */
export function planReplies(gesture: GestureId, friends: string[], residents: any[] = [], random = Math.random): PlannedReply<any>[] {
  const fromFriends = friends.map((name) => {
    const { delay, [gesture]: reply } = FRIEND_REPLIES[name];
    return { who: name, ...reply, at: delay + random() * 0.25 };
  });
  const fromResidents = residents.map((who, i) => ({
    who, ...RESIDENT_REPLIES[gesture][i % RESIDENT_REPLIES[gesture].length],
    seconds: 2 + (i % 3) * 0.4, at: RESIDENT_DELAY + i * 0.55 + random() * 0.3,
  }));
  return spread([...fromFriends, ...fromResidents]);
}

/**
 * 仲間がまだ返せないとき、返しの時刻を後ろへずらす。ずらした分だけ終わりも延びる。
 * due は始めに決めた時刻。立ち止まらせるのは、ずらす前のこの時刻からにする。
 * others はほかの返し。着いた仲間どうしや住人と、同時に始まらないようにする。
 * まだ歩いている仲間は、いつ始めるか決まっていないので、重なりに数えない。
 */
export function postponeReply(act: Act, { time, dt, moving, others }: { time: number; dt: number; moving: boolean; others: Act[] }) {
  if (act.begun) return false;
  const waited = act.waited ?? 0;
  const crowded = others.some((o) => (o.begun || !o.waited) && Math.abs(o.at - time) < MIN_GAP);
  if (waited < REPLY_PATIENCE && (moving || (waited > 0 && crowded))) {
    Object.assign(act, { due: act.due ?? act.at, at: act.at + dt, until: act.until + dt, waited: waited + dt });
    return true;
  }
  act.begun = true;
  // 遅れて始めた返しの本当の時刻。ほかの返しが、これと重ならないように見る
  act.at = time;
  return false;
}

/** 返す仲間が、いま立ち止まるか。clear は、いる所が道や印や扉の前でないこと。 */
export const stopsToReply = (act: Act, time: number, clear: boolean) =>
  time >= (act.due ?? act.at) && (clear || Boolean(act.begun) || (act.waited ?? 0) >= ROAD_PATIENCE);
