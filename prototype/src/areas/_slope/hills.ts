// 試しの坂の地形。傾きの限度と走り心地を決めるために、性質の違う坂を1か所に並べる。
// 座標はエリアの中心が原点で、-Zが北。南（+Z）の端の通路から入り、北へ上る。

export const TOP = 4;

const clamp = (t: number) => Math.max(0, Math.min(1, t));
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** 西は、長くてゆるい坂。 */
const gentle = (z: number) => TOP * clamp((14 - z) / 28);
/** 東は、短くて急な坂。 */
const steep = (z: number) => TOP * clamp((4 - z) / 10);
/** 真ん中は、南を向いた崖。 */
const cliff = (z: number) => TOP * clamp((-2 - z) / 0.6);

/**
 * 台地にくぼみを1つ。西側は車には急で、東側は車でも出られる。
 * near を狭くすると、底に止まった車の前後がどちらも急になって、動けなくなる。
 */
export const HOLLOW = { x: 12, z: -20, depth: 1.8, near: 4.4, far: 8.5 };

function hollow(x: number, z: number) {
  const dx = x - HOLLOW.x;
  const dz = z - HOLLOW.z;
  const distance = Math.hypot(dx, dz);
  const east = distance ? Math.max(0, dx / distance) : 0;
  const reach = mix(HOLLOW.near, HOLLOW.far, east * east);
  return HOLLOW.depth * smooth(clamp(1 - distance / reach));
}

/** 歩けるが車では上れない、小さな丘。 */
export const KNOLL = { x: -18, z: 16, height: 1.7, r: 4 };

const knoll = (x: number, z: number) => KNOLL.height * smooth(clamp(1 - Math.hypot(x - KNOLL.x, z - KNOLL.z) / KNOLL.r));

export function heightAt(x: number, z: number) {
  const west = clamp((-6 - x) / 2);
  const east = clamp((x - 6) / 2);
  const rise = west ? mix(cliff(z), gentle(z), smooth(west)) : east ? mix(cliff(z), steep(z), smooth(east)) : cliff(z);
  // 外は平らなので、囲いの茂みより外側で下ろす。内側で下ろすと、歩ける所に崖ができる
  const edge = smooth(clamp((30 - Math.max(Math.abs(x), Math.abs(z))) / 2.5));
  return Math.max(0, rise - hollow(x, z) + knoll(x, z)) * edge;
}
