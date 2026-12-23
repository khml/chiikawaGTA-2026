// 行動ボタンの相手が重なったときの決まり。描画は扱わない。
import { VILLAGER_RADIUS } from "./villagers.js";

/**
 * 行動ボタンの相手が重なったときに、いちばん近いものを選ぶ。
 * options は { gap, ... } で、相手がいないものは空でよい。同じ近さなら先に書いた方。
 */
export const nearest = (...options) => options.filter(Boolean).sort((a, b) => a.gap - b.gap)[0];

/**
 * ジャンプのボタンの、いまの役目 { label, use() }。ふだんのジャンプのままなら null。
 * 場面ごとにボタンを増やすと小さい画面に置けないので、遊びの側が action を持つ間だけ、同じボタンの役目を替える。
 */
export const jumpActionOf = ({ play }, { driving, indoors }) => (driving || indoors ? null : play?.action ?? null);

/**
 * 歩いているときの相手。car は停めた車、client は依頼のある住人、offer は代わってもらえる町の車
 * （offer.gap は車の縁まで）、ring は海の家の浮き輪、stage は演奏を始める場所、meal は食事の場所、
 * feature は町に足した遊び（features.js）の相手。
 * 車と比べられるよう、住人も体の縁までの距離にする。
 */
export function footTargetOf(position, { car, client, offer, ring, stage, meal, feature }) {
  return nearest(car && { car, gap: car.distanceTo(position) },
    client && { client, gap: Math.hypot(client.x - position.x, client.z - position.z) - VILLAGER_RADIUS },
    offer && { offer, gap: offer.gap }, ring && { ring, gap: ring.gap }, stage && { stage, gap: stage.gap },
    meal && { meal, gap: meal.gap }, feature && { feature, gap: feature.gap });
}
