// 草むしり検定の進み方。描画に依存しない。

export const WEED_COUNT = 12;
export const PICK_RADIUS = 0.75;
/** 抜いた直後の足元に次が生えると、歩かずに稼げてしまうので、これより近くには生やさない。 */
export const MIN_SPAWN_DISTANCE = 4;
export const CHAIN_SECONDS = 3;
export const WEED_YEN = 8;
export const GOLD_YEN = 16;
const CHAIN_YEN = 1;
const CHAIN_LIMIT = 5;
// 生え直す草のうち、この間隔で1本が金色。最初の数本を抜けば1本目に出会える
const GOLD_EVERY = 7;
const FIRST_GOLD = 3;

/**
 * spots は草の生える候補の場所で、並び順に使う。乱数にしないのは、試験で同じ順を再現するため。
 * 返す物の約束は missions.js の MissionBoard を参照。
 */
export function weeding(spots) {
  const weeds = spots.slice(0, WEED_COUNT).map(({ x, z }) => ({ x, z, kind: "grass" }));
  let cursor = WEED_COUNT;
  let spawned = 0;
  let count = 0;
  let bonus = 0;
  let chain = 0;
  let sincePick = Infinity;
  let driving = false;

  function spawn(player) {
    const free = spots.map((_, i) => (cursor + i) % spots.length)
      .filter((i) => weeds.every((w) => w.x !== spots[i].x || w.z !== spots[i].z));
    const gap = (i) => Math.hypot(spots[i].x - player.x, spots[i].z - player.z);
    const next = free.find((i) => gap(i) >= MIN_SPAWN_DISTANCE) ?? free.reduce((a, b) => (gap(a) >= gap(b) ? a : b));
    cursor = next + 1;
    const { x, z } = spots[next];
    return { x, z, kind: spawned++ % GOLD_EVERY === FIRST_GOLD ? "goldgrass" : "grass" };
  }

  return {
    targets: weeds,
    get text() {
      if (driving) return "車を降りて、草をぬこう";
      return count ? `${count}本ぬいた　おまけ+${bonus}円` : "金色の草は高得点！ 草をたくさんぬこう";
    },
    get short() {
      if (driving) return "車を降りる";
      return count ? `${count}本ぬいた` : "草をぬく";
    },
    update(dt, player) {
      sincePick += dt;
      driving = player.driving;
      if (driving) return null;
      const at = weeds.findIndex((w) => Math.hypot(w.x - player.x, w.z - player.z) < PICK_RADIUS + (player.reach ?? 0));
      if (at < 0) return null;

      const gold = weeds[at].kind === "goldgrass";
      chain = sincePick <= CHAIN_SECONDS ? chain + 1 : 0;
      sincePick = 0;
      const extra = Math.min(chain, CHAIN_LIMIT) * CHAIN_YEN;
      count++;
      bonus += WEED_YEN + (gold ? GOLD_YEN : 0) + extra;
      weeds[at] = spawn(player);
      const praise = gold ? "金色の草！" : chain ? `${chain + 1}れんぞく！` : "ぬけた！";
      return { type: "progress", text: `${praise} ${count}本` };
    },
    timeUp: () => (count ? { bonus } : null),
  };
}
