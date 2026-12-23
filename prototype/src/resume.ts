// 依頼の途中で閉じても続けられるようにする記録と、その点検。描画に依存しない。
import type { Mission, MissionBoard } from "./missions.ts";
import type { Point, Rect } from "./movement.ts";

/** 依頼のほかに、続きを始める所を決める物。 */
export interface Place extends Point {
  who: number;
  together: boolean;
  /** 運転していた車。降りた子のそばに置き直す。 */
  car: { index: number; x: number; z: number; heading: number } | null;
}
export interface Run extends Place {
  /** 受けた依頼1回ごとの名前。終えた依頼を、ほかのタブの古い状態が書き戻さないために使う。 */
  id: string;
  area: string;
  title: string;
  /** 依頼の中身の控え。 */
  mark: string;
  stage: number;
  /** まだ集めていない目標の番号。play を持つ段階は始めからなので、空。 */
  left: number[];
  /** 時間制限が無ければ null。 */
  timeLeft: number | null;
  /** 時間を戻してやり直した回数。増えたときだけ、残り時間が増えてよい。 */
  retry: number;
  /** 受けたときまでに、この依頼を終えていた回数。 */
  times: number;
}
interface Drawer { read(): any; write(value: unknown): boolean }

// 終えた依頼の名前を覚えておく数。同時に開くタブより十分多ければよい
const REMEMBERED = 20;

export const missionsOf = (board: MissionBoard): Mission[] =>
  [...board.missions, ...board.own, board.spot, board.nightMission, ...[...board.offers.values()].flatMap(({ list }) => list), ...board.extras].filter(Boolean);

/** 依頼の中身が変わると値が変わる。報酬の調整くらいでは、続きを捨てない。 */
export function markOf({ seconds, stages }: Mission) {
  const shape = JSON.stringify([seconds ?? null, stages.map(({ text, kind, carry, onFoot, play, targets }) =>
    [text, kind, carry, onFoot, Boolean(play), targets.map(({ x, z }) => [Math.round(x * 10), Math.round(z * 10)])])]);
  let hash = 0;
  for (let i = 0; i < shape.length; i++) hash = (Math.imul(hash, 31) + shape.charCodeAt(i)) | 0;
  return (hash >>> 0).toString(36);
}

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const isPose = (p: any) => Number.isFinite(p?.x) && Number.isFinite(p?.z);

function isRun(run: any): run is Run {
  return Boolean(run) && [run.id, run.area, run.title, run.mark].every((v) => typeof v === "string")
    && [run.stage, run.retry, run.times, run.who].every(isCount) && run.who < 4 && typeof run.together === "boolean"
    && Array.isArray(run.left) && run.left.every(isCount)
    && (run.timeLeft === null || (Number.isFinite(run.timeLeft) && run.timeLeft > 0)) && isPose(run)
    && (run.car === null || (isPose(run.car) && isCount(run.car?.index) && Number.isFinite(run.car.heading)));
}

/** 記録の中の依頼を、いまの町でそのまま続けられるなら返す。 */
export function restorable(board: MissionBoard, run: Run, bounds: Rect[]) {
  const mission = missionsOf(board).find(({ title }) => title === run.title);
  if (!mission || markOf(mission) !== run.mark || board.timesOf(run.title) > run.times) return null;
  const stage = mission.stages[run.stage];
  if (!stage || (run.timeLeft === null) === Number.isFinite(mission.seconds)) return null;
  if (!stage.play && (!run.left.length || new Set(run.left).size !== run.left.length || run.left.some((i) => !stage.targets[i]))) return null;
  const inTown = bounds.some(({ minX, maxX, minZ, maxZ }) => run.x >= minX && run.x <= maxX && run.z >= minZ && run.z <= maxZ);
  return inTown ? mission : null;
}

/** 記録の段階から、依頼を受けた状態にする。 */
export function takeUp(board: MissionBoard, mission: Mission, run: Run) {
  board.wait();
  board.current = mission;
  board.active = true;
  board.special = mission.night ? mission : undefined;
  // 終えたときに次の番へ進むよう、この依頼の番に合わせる
  const offer = board.offers.get(mission.from);
  if (offer) offer.turn = offer.list.indexOf(mission);
  else if (board.missions.includes(mission)) board.index = board.missions.indexOf(mission);
  board.enterStage(run.stage);
  const { targets } = mission.stages[run.stage];
  if (!board.play) board.remaining = run.left.map((i) => targets[i]);
  board.timeLeft = run.timeLeft === null ? Infinity : Math.min(run.timeLeft, board.play?.seconds ?? mission.seconds);
}

/** 保存場所にある、途中の依頼の記録。 */
export class RunLog {
  drawer: Drawer;

  constructor(drawer: Drawer) {
    this.drawer = drawer;
  }

  data(): { run: Run | null; ended: string[] } {
    const { run, ended } = this.drawer.read() ?? {};
    return { run: isRun(run) ? run : null, ended: Array.isArray(ended) ? ended.filter((id) => typeof id === "string") : [] };
  }

  read() {
    const { run, ended } = this.data();
    return run && !ended.includes(run.id) ? run : null;
  }

  save(run: Run) {
    const { run: kept, ended } = this.data();
    if (ended.includes(run.id)) return;
    // 同じ依頼を2つのタブで続けても、時間の多い方で上書きしない
    const timeLeft = kept?.id === run.id && kept.retry >= run.retry && run.timeLeft !== null
      ? Math.min(kept.timeLeft, run.timeLeft) : run.timeLeft;
    this.drawer.write({ run: { ...run, timeLeft }, ended });
  }

  /** 終えた、失敗した、やめた、続けられない依頼の記録を片付ける。 */
  end(id: string) {
    const { run, ended } = this.data();
    this.drawer.write({ run: run?.id === id ? null : run, ended: [...ended.filter((other) => other !== id), id].slice(-REMEMBERED) });
  }
}

/** 町の依頼の進みを見て、記録を書くときと片付けるときを決める。 */
export class Tracker {
  log: RunLog;
  newId: () => string;
  current: { id: string; board: MissionBoard; mission: Mission; times: number; retry: number; seen: string; time: number } | null = null;

  constructor(log: RunLog, newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`) {
    this.log = log;
    this.newId = newId;
  }

  /** いま受けている依頼に合わせる。書き残すべき変化があれば true。 */
  sync(board: MissionBoard) {
    const mission = board.active ? board.current : null;
    if (this.current && (this.current.mission !== mission || this.current.board !== board)) {
      this.log.end(this.current.id);
      this.current = null;
    }
    if (!mission) return false;
    this.current ??= { id: this.newId(), board, mission, times: board.timesOf(mission.title), retry: 0, seen: "", time: board.timeLeft };
    const { current } = this;
    if (board.timeLeft > current.time) current.retry++;
    current.time = board.timeLeft;
    const seen = `${board.stageIndex}:${board.remaining.length}:${current.retry}`;
    const changed = seen !== current.seen;
    current.seen = seen;
    return changed;
  }

  /** 記録から続けた依頼は、同じ1回として扱う。 */
  adopt(board: MissionBoard, run: Run) {
    this.current = { id: run.id, board, mission: board.current, times: run.times, retry: run.retry, seen: "", time: board.timeLeft };
  }

  write(area: string, place: Place) {
    if (!this.current) return;
    const { id, board, mission, times, retry } = this.current;
    const { targets, play } = mission.stages[board.stageIndex];
    this.log.save({
      ...place, id, area, title: mission.title, mark: markOf(mission), times, retry, stage: board.stageIndex,
      left: play ? [] : board.remaining.map((t) => targets.indexOf(t)),
      timeLeft: Number.isFinite(board.timeLeft) ? board.timeLeft : null,
    });
  }
}
