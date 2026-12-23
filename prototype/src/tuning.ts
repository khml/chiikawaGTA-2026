// 壊れる町の手応えと強さを決める値。調整はここで行う。
// 車のふつうの加減速（vehicle.ts、traffic.ts）と、どの物がどの壊れやすさか（destruction.ts）は持たない。

/**
 * 壊れやすさの段ごとの値。speed を上げると勢いを付けないと壊れなくなり、
 * drag を上げると壊したときに車が大きく減速する。
 */
export const FRAGILITY = {
  small: { speed: 1.5, drag: 0.05 },
  bush: { speed: 2.5, drag: 0.15 },
  tree: { speed: 5, drag: 0.6 },
};
/** 車どうしの正面衝突で、ぶつけた側が失う速さの割合。 */
export const HEAD_ON_SPEED_LOSS_RATIO = 0.3;
/**
 * 草原の大通りで運転する車の最高速の倍率 ratio と上限 max（m/s）。reach は、効かせる範囲の草原の中心からの東西の幅の半分（m）。
 * reach を広げると、角の手前で速さが落ちきらない。
 */
export const BOULEVARD_BOOST = { ratio: 1.5, max: 16, reach: 32 };
/** 煙が出るほど傷んだ車の、最高速の割合。下げるほど傷んだ車が遅くなる。 */
export const SMOKING_CAR_TOP_SPEED_RATIO = 0.7;

/** これより遅い衝突（m/s）では傷まない。 */
export const HARMLESS_IMPACT_SPEED = 3;
/** 傷まない速さを超えた分の 1 m/s ごとに増える傷み。上げるほど早く壊れる。最高速の正面衝突で12.5。 */
export const DAMAGE_PER_IMPACT_SPEED = 2.5;
/** 木を倒したときに増える傷み。 */
export const TREE_BREAK_DAMAGE = 2.5;
/** 車が動かなくなる傷みの量。 */
export const WRECKED = 100;
/** 見た目と走りが変わる傷みの量。超えた数が段階（0〜4）になる。 */
export const DAMAGE_STAGES = [25, 50, 75, WRECKED];

/** 壊れた物が元に戻るまでの秒数。 */
export const RESTORE_SECONDS = 60;
/** 目の前で急に生えないよう、プレイヤーがこれより近いうちは戻さない。 */
export const RESTORE_DISTANCE = 20;
/** 傷みきった車が直るまでの秒数。 */
export const REPAIR_SECONDS = 30;
/** 大破した町の車が、道に残っている秒数。長いほど後ろの車が長く待つ。 */
export const WRECKED_TRAFFIC_CLEAR_SECONDS = 20;

/** 車に押された車の滑りにくさ（m/s²）。上げるほど、同じ距離を短い時間で滑る。 */
export const PUSHED_CAR_FRICTION = 8;
/** 押された車が滑る距離は「当たった速さ×これ − 次の値」m。上げるほど遠くまで飛ぶ。 */
export const SLIDE_DISTANCE_PER_IMPACT_SPEED = 0.375;
export const SLIDE_DISTANCE_REDUCTION = 0.5;

/** 画面が揺れる秒数。 */
export const SHAKE_SECONDS = 0.25;
/** いちばん強い揺れの幅（m）。 */
export const SHAKE_REACH = 0.12;
