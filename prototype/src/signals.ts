// 描画に依存しない、信号の色。時間だけで決まるので、車、バス、灯り、渡る住人が同じ時計から同じ色を読める。

export type Light = "green" | "yellow" | "red";
/** main は大通り、side は大通りへ出てくる脇道。 */
export type Approach = "main" | "side";
export type Lights = Record<Approach, Light>;

// 両方赤の間は、黄で入った車が出ていくための時間
const PHASES: (Lights & { seconds: number })[] = [
  { main: "green", side: "red", seconds: 8 },
  { main: "yellow", side: "red", seconds: 2 },
  { main: "red", side: "red", seconds: 1 },
  { main: "red", side: "green", seconds: 7 },
  { main: "red", side: "yellow", seconds: 2 },
  { main: "red", side: "red", seconds: 1 },
];
export const CYCLE_SECONDS = PHASES.reduce((sum, { seconds }) => sum + seconds, 0);

export function lightsAt(time: number): Lights {
  let left = time % CYCLE_SECONDS;
  return PHASES.find(({ seconds }) => (left -= seconds) < 0) ?? PHASES.at(-1);
}

/** その向きの青が、あと何秒続くか。青でなければ0。渡りきれるかを決めるのに使う。 */
export function greenLeft(time: number, approach: Approach): number {
  let left = time % CYCLE_SECONDS;
  const phase = PHASES.find(({ seconds }) => (left -= seconds) < 0) ?? PHASES.at(-1);
  return phase[approach] === "green" ? -left : 0;
}
