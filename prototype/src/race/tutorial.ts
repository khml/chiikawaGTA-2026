// 練習の進み方。1つできたら次へ進む。画面の文は、キーで遊ぶか指で遊ぶかで分ける。
export interface Lesson { id: "steer" | "drift" | "dash" | "parcel" | "item"; keys: string; touch: string }

export const LESSONS: Lesson[] = [
  { id: "steer", keys: "← と → を押して、左右に曲がってみよう", touch: "左下の丸を左右に動かして、曲がってみよう" },
  { id: "drift", keys: "← か → を押したまま、Space を押し続けよう（青い火花が出るまで）", touch: "丸を横に倒したまま「ドリフト」を押し続けよう（青い火花が出るまで）" },
  { id: "dash", keys: "火花が出たら Space を離す。ダッシュ！", touch: "火花が出たら「ドリフト」を離す。ダッシュ！" },
  { id: "parcel", keys: "道の黄色い包みを通って、アイテムを取ろう", touch: "道の黄色い包みを通って、アイテムを取ろう" },
  { id: "item", keys: "E でアイテムを使おう（どんぐりは投げる、かさは身を守る）", touch: "左上の枠を押してアイテムを使おう（どんぐりは投げる、かさは身を守る）" },
];

/** ハンドルは、左右それぞれこの秒数切ったら、できたとする。 */
const TURNED = 0.4;

export interface Progress { index: number; left: number; right: number }
export interface Seen { steer: number; drifting: boolean; level: number; boost: number; held: boolean }

export const startLessons = (): Progress => ({ index: 0, left: 0, right: 0 });
export const lessonOf = (progress: Progress): Lesson | null => LESSONS[progress.index] ?? null;

/** 自動で走る間に包みを先に拾うと、説明を読む前に道具の課題へ進んでしまう。 */
export function itemsActive(progress: Progress) {
  const lesson = lessonOf(progress);
  return !lesson || lesson.id === "parcel" || lesson.id === "item";
}

export function stepLessons(progress: Progress, seen: Seen, dt: number): Progress {
  const lesson = lessonOf(progress);
  if (!lesson) return progress;
  const next = { ...progress };
  if (seen.steer > 0.3) next.left += dt;
  if (seen.steer < -0.3) next.right += dt;
  const done = {
    steer: next.left >= TURNED && next.right >= TURNED,
    drift: seen.level >= 1,
    dash: seen.boost > 0,
    parcel: seen.held,
    item: !seen.held,
  }[lesson.id];
  if (done) next.index++;
  // ためる前に離してしまったら、ドリフトからやり直す
  else if (lesson.id === "dash" && !seen.drifting) next.index--;
  return next;
}
