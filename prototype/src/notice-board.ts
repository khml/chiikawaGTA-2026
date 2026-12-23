// 依頼の掲示板と、草むしり検定の級の決まり。描画と画面に依存しない。

import type { Mission, MissionBoard, MissionPoint } from "./missions.ts";

/** お財布。done は題ごとの終えた回数、rank は受かった級の数、exam は掲示板で選び直した級の番号。 */
export interface Wallet { money: number; done?: Record<string, number>; rank?: number; exam?: number }
interface Rank { name: string; count: number; seconds: number; cheer: number }
interface NoticeArea { id: string; name: string; missions: Mission[]; kitchen?: { who: string; [extra: string]: any } }
/** 掲示板の1行。お手伝い（kitchen）は、依頼の形を持たない。 */
export interface Notice {
  key: string; area: string; title: string; board: MissionBoard; start: MissionPoint;
  about: string; reward: string; times: number;
  mission?: Mission; kitchen?: boolean;
}

export const KITCHEN_TITLE = "ラーメン屋のお手伝い";

/**
 * 易しい順。count は抜く数、cheer は初めて受かったときの祝い金。
 * seconds は、最寄りの草へ走り続ける自動操縦の時間（e2e/notice.mjs）に3割以上の余りを付けた値。
 */
export const RANKS: Rank[] = [
  { name: "5級", count: 8, seconds: 30, cheer: 100 },
  { name: "4級", count: 12, seconds: 40, cheer: 200 },
  { name: "3級", count: 16, seconds: 50, cheer: 300 },
  { name: "2級", count: 20, seconds: 65, cheer: 400 },
  { name: "1級", count: 24, seconds: 70, cheer: 500 },
];

/** 次に受ける級。rank は受かった級の数、exam は掲示板で選び直した級の番号。まだ受けられない級は選べない。 */
export const gradeOf = ({ rank = 0, exam = rank }: Pick<Wallet, "rank" | "exam">) => RANKS[Math.min(exam, rank, RANKS.length - 1)];

/** 合格を記録し、祝い金を返す。受かったことのある級では0円。 */
export function passExam(wallet: Pick<Wallet, "rank" | "exam">, grade: Rank) {
  const passed = wallet.rank ?? 0;
  delete wallet.exam;
  if (RANKS.indexOf(grade) !== passed) return 0;
  wallet.rank = passed + 1;
  return grade.cheer;
}

export function countDone(wallet: Pick<Wallet, "done">, title: string, times = (wallet.done?.[title] ?? 0) + 1) {
  if (wallet.done) wallet.done[title] = times;
}

/** 保存した記録から、終えた回数と級を戻す。前の版の記録や壊れた値は、無かったことにする。 */
export function restoreRecord(saved: any): { done: Record<string, number>; rank: number } {
  const { done, rank } = saved ?? {};
  const counts: [string, any][] = done && typeof done === "object" && !Array.isArray(done) ? Object.entries(done) : [];
  return {
    done: Object.fromEntries(counts.filter(([, times]) => Number.isSafeInteger(times) && times > 0)),
    rank: Number.isInteger(rank) && rank >= 0 && rank <= RANKS.length ? rank : 0,
  };
}

/** いま受けられない理由。受けられるなら null。順番待ちは、掲示板で選べば飛ばせるので理由にしない。 */
export function reasonOf(board: MissionBoard, mission: Mission) {
  if (board.active && board.mission === mission) return "いま受けている";
  if ((mission.night || mission.nightOnly) && !board.dark) return "夜だけの依頼。暗くなると受けられる";
  if (mission.night && board.nightDone) return "今夜はもう終えた。次の夜に受けられる";
  const { unlock } = mission;
  const times = unlock && board.timesOf(unlock.title);
  return unlock && times < unlock.times ? `「${unlock.title}」を${unlock.times}回終えると受けられる（いま${times}回）` : null;
}

/** 掲示板に並べる依頼。boards は areas と同じ順の MissionBoard。 */
export function noticeList(areas: NoticeArea[], boards: MissionBoard[]): Notice[] {
  return areas.flatMap((area, i) => {
    const board = boards[i];
    const entries: Notice[] = area.missions.map((mission) => ({
      key: `${area.id}:${mission.title}`, area: area.name, title: mission.title, board, mission, start: mission.start,
      about: mission.stages[0].text,
      // 演奏会は出来ばえで、検定は抜いた数で増える
      reward: mission.spot ? `${mission.reward}円から` : mission.exam ? `${mission.reward}円＋抜いた分` : `${mission.reward}円`,
      times: board.timesOf(mission.title),
    }));
    // お手伝いは依頼の形を持たないので、同じ住人の依頼を受ける所を始まる場所にする
    const beside = area.kitchen && area.missions.find(({ from }) => from === area.kitchen.who);
    if (beside) {
      entries.push({
        key: `${area.id}:${KITCHEN_TITLE}`, area: area.name, title: KITCHEN_TITLE, board, kitchen: true, start: beside.start,
        about: "料理番に話しかけて、注文どおりにラーメンを作る", reward: "作った1杯ごと", times: board.wallet.done?.[KITCHEN_TITLE] ?? 0,
      });
    }
    return entries;
  });
}

/** 選んだ依頼の案内。MissionBoard.guide が返す依頼の代わりに、案内の表示へ渡す。 */
export function leadOf({ board, mission, title, start, kitchen }: Pick<Notice, "board" | "mission" | "title" | "start" | "kitchen">) {
  const reason = mission && reasonOf(board, mission);
  const [hint, brief] = reason ? [reason, "今は受けられない"]
    : mission?.own ? ["そり小屋で受けられるよ", "そり小屋へ"]
    : kitchen || mission.from ? ["料理番や依頼主に話しかけると受けられるよ", "話しかける"]
      : mission.spot ? ["「演奏する」で始まるよ", "演奏する"] : ["紫の光に入ると始まるよ", "紫の光へ"];
  return { title, start, lead: "掲示板の依頼", hint, brief };
}
