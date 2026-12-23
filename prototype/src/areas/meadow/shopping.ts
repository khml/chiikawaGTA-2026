// 商店街の配置。見た目（shopping-view.js）、当たり判定、扉の場所、地図が同じ値を使う。RESERVED.shopping の中に収める。

/** 店の建物の大きさ。正面は +Z。 */
export const STORE_SIZE = { width: 3.6, depth: 2.4 };
const ROW = 31.6;

/** kind "storefront" の目印。room は rooms.ts の部屋の id で、color は地図の色。 */
export const STOREFRONTS = [
  { room: "clothesShop", sign: "ふくや", x: 8, color: "#e68aa6" },
  { room: "furnitureShop", sign: "かぐや", x: 13.4, color: "#8a9a6a" },
  { room: "bakery", sign: "パンや", x: 18.8, color: "#e0894a" },
  { room: "toyShop", sign: "おもちゃ", x: 24.2, color: "#5f9fd0" },
  // r は、扉の場所を決める、建物の中心から正面までの目安
].map((shop) => ({ ...shop, kind: "storefront", z: ROW, r: 1.5, face: 0 }));

/** 旗を渡す柱。 */
export const FLAG_POLES = [6, 16.1, 26.4].map((x) => ({ x, z: 35.4 }));
export const BENCHES = [10.7, 21.5].map((x) => ({ x, z: 37.8 }));
export const STREET_LAMPS = [6, 16.1, 26.4].map((x) => ({ x, z: 38.6 }));

// 外側の街並みの固い物は円だけ（すき間の点検が円を前提にする）なので、建物は円を並べて近似する
export const SHOPPING_SOLIDS = [
  ...STOREFRONTS.flatMap(({ x, z }) => [-0.7, 0.7].map((dx) => ({ x: x + dx, z, r: 1.25 }))),
  ...[...FLAG_POLES, ...STREET_LAMPS].map(({ x, z }) => ({ x, z, r: 0.2 })),
  ...BENCHES.flatMap(({ x, z }) => [-0.4, 0.4].map((dx) => ({ x: x + dx, z, r: 0.45 }))),
];
