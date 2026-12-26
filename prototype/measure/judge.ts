// 前の版より重くなったかを、ばらつきと区別して決める。
/** これ以上の割合で増えたら重いとする。時間は同じ版でも揺れ、数はほとんど揺れない。 */
export const LIMITS = { time: 0.1, count: 0.05 };
// 差の向きがこの割合だけそろわないと、たまたまの揺れとみなす
const AGREEMENT = 0.8;

/** 場面で使う町の、ある版での姿。 */
export interface Stage { center: { x: number; z: number } | null; scope: boolean }

/** 2つの版で、同じ場所の同じ物を測れない理由。測れるなら undefined。 */
export function incomparable({ at, scope }: { at?: [number, number]; scope?: boolean }, base: Stage, now: Stage) {
  const lacking = (has: (stage: Stage) => boolean) => [!has(base) && "比べる版", !has(now) && "いまの版"].filter(Boolean).join("と");
  const townless = lacking(({ center }) => center !== null);
  if (townless) return `${townless}に、この町がない`;
  // 道の途中を使う場面は町と一緒に動くが、決まった座標の場面は、町が動くと別の場所を映す
  if (at && Math.hypot(base.center.x - now.center.x, base.center.z - now.center.z) > 0) {
    const [was, is] = [base, now].map(({ center }) => `${center.x},${center.z}`);
    return `町の中心が違う（${was} → ${is}）`;
  }
  const scopeless = scope && lacking((stage) => stage.scope);
  return scopeless ? `${scopeless}の、測る場所に望遠鏡がない` : undefined;
}

export type Verdict = "重くなった" | "軽くなった" | "変わらない" | "測れなかった";
export interface Judged { base: number; now: number; ratio: number; verdict: Verdict }

export function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const usable = (value: number) => Number.isFinite(value) && value > 0;

/** base と now は、続けて測った対の順に並べる。機械の混み具合が途中で変わっても、対の中では同じくらい効く。 */
export function judge(base: number[], now: number[], limit: number): Judged {
  const whole = base.length > 0 && base.length === now.length && [...base, ...now].every(usable);
  if (!whole) return { base: NaN, now: NaN, ratio: NaN, verdict: "測れなかった" };
  const ratios = now.map((value, i) => value / base[i]);
  const ratio = median(ratios);
  const agree = (up: boolean) => ratios.filter((r) => (up ? r > 1 : r < 1)).length >= ratios.length * AGREEMENT;
  let verdict: Verdict = "変わらない";
  if (ratio >= 1 + limit && agree(true)) verdict = "重くなった";
  else if (ratio <= 1 / (1 + limit) && agree(false)) verdict = "軽くなった";
  return { base: median(base), now: median(now), ratio, verdict };
}

/** 対の比の標準偏差。同じ版どうしを測って、測り方の揺れの大きさを知るのに使う。 */
export function spread(base: number[], now: number[]) {
  const ratios = now.map((value, i) => value / base[i]);
  const mean = ratios.reduce((sum, r) => sum + r, 0) / ratios.length;
  return Math.sqrt(ratios.reduce((sum, r) => sum + (r - mean) ** 2, 0) / ratios.length);
}

/**
 * 差が出た値だけを新しく測り直し、2度とも同じ向きのときだけ認める。
 * 限度を上げる案は採らない。同じ版どうしでも16%の差が出たことがあり、それを超える限度では、本当に重くなった分も見落とす。
 */
export function confirm(first: Judged, base: number[], now: number[], limit: number): Judged {
  const again = judge(base, now, limit);
  const settled = first.verdict === again.verdict || again.verdict === "測れなかった";
  return { ...again, verdict: settled ? again.verdict : "変わらない" };
}
