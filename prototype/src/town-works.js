// 町づくりの決まり。何がいくらで、どこに建ち、どこが通れなくなるか。描画に依存しない。

/** 1回ずつ入れる額。 */
export const STEP_YEN = 100;

/** 町づくりの箱。掲示板の横で、掲示板を読む場所と重ならない。座標は草原の中心から。 */
export const BOX = { area: "meadow", x: -2.2, z: 1.9, r: 0.35 };

/** つり橋風の飾り道の、長さと幅の半分。 */
export const PATH = { half: 2.5, width: 0.8 };

// 両わきの手すりは、柱の円を体が抜けられない間隔で並べる
const rails = ({ x, z }) => [-1, 1].flatMap((side) => Array.from({ length: PATH.half * 2 + 1 }, (_, i) => ({
  x: x - PATH.half + i, z: z + side * PATH.width, r: 0.18,
})));
const circle = (r) => ({ x, z }) => [{ x, z, r }];

/**
 * 建てる物。at はエリアの中心からの位置で、建つ前から空けてある。solids は建ったあと通れない所。
 * at の無い物は、町ではなく部屋が変わる。use は、建った物のそばで押すボタンの言葉。
 * cost は、1分に250円ほど稼ぐとして、全部で1時間弱になるようにした。
 */
export const WORKS = [
  { id: "pinwheels", area: "field", name: "かざぐるまの丘", place: "草むしりの野原の北", cost: 1500,
    at: { x: 7.25, z: -22 }, solids: circle(1.8), use: "ふうっと吹く" },
  { id: "path", area: "forest", name: "つり橋の飾り道", place: "大きな森の南", cost: 1800,
    at: { x: 2, z: 21.5 }, solids: rails, use: "灯りをつける" },
  { id: "fountain", area: "meadow", name: "ふんすい", place: "草原の掲示板のそば", cost: 2000,
    at: { x: -1.75, z: 3.7 }, solids: circle(1), use: "水を高くする" },
  { id: "home", area: "meadow", name: "おうちを広げる", place: "丸いおうちが広くなって、飾る場所がふえる", cost: 2000 },
  { id: "lighthouse", area: "beach", name: "とうだい", place: "海辺の西のはし", cost: 2800,
    at: { x: -23.5, z: 13.25 }, solids: circle(1.1), use: "上からながめる" },
  { id: "wheel", area: "festival", name: "かんらんしゃのりば", place: "お祭り広場の観覧車", cost: 3400,
    at: { x: 21.5, z: 4.9 }, solids: circle(0.75), use: "観覧車に乗る" },
];

export const workOf = (id) => WORKS.find((work) => work.id === id);

export const emptyWorks = () => ({ paid: {} });

/** 記録から戻す。壊れた記録は、読める額だけを残す。 */
export function restoreWorks(saved) {
  const paid = {};
  for (const { id, cost } of WORKS) {
    const yen = saved?.paid?.[id];
    if (Number.isSafeInteger(yen) && yen > 0) paid[id] = Math.min(yen, cost);
  }
  return { paid };
}

export const paidOf = (state, id) => state.paid[id] ?? 0;
export const leftOf = (state, id) => workOf(id).cost - paidOf(state, id);
export const isBuilt = (state, id) => leftOf(state, id) === 0;

/** 持っているお金と、足りない分を超えない額を入れる。pay は実際に払う額。 */
export function give(state, money, id, yen) {
  const pay = Math.max(0, Math.min(yen, money, leftOf(state, id)));
  return { pay, state: { paid: { ...state.paid, [id]: paidOf(state, id) + pay } } };
}

/** 通れない所を、世界の座標で返す。箱はいつもある。区別できるよう id を付ける。 */
export function worksSolids(areas, state) {
  const centerOf = (id) => areas.find((area) => area.id === id)?.center;
  const shifted = (id, list, name) => {
    const center = centerOf(id);
    return center ? list.map((o, i) => ({ x: o.x + center.x, z: o.z + center.z, r: o.r, id: `works:${name}:${i}` })) : [];
  };
  return [
    ...shifted(BOX.area, [BOX], "box"),
    ...WORKS.filter(({ id, at }) => at && isBuilt(state, id)).flatMap((work) => shifted(work.area, work.solids(work.at), work.id)),
  ];
}
