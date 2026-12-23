// 速さを測る場面。手元の計測と実機の計測で同じ場面を見られるよう、値だけを書く。
/**
 * at は立つ場所、look は見る先。どちらも省くと、そのエリアの道の上から真ん中を見る。
 * @typedef {{ name: string, area: string, at?: number[], look?: number[], night?: boolean, sky?: "rain" | "snow", season?: string, driving?: boolean }} Scene
 */
const AREAS = [["草原", "meadow"], ["野原", "field"], ["お祭り広場", "festival"], ["海辺", "beach"], ["森", "forest"]];
const PARK = { area: "meadow", at: [-28, -13], look: [-37, -29] };

/** @type {Scene[]} */
export const SCENES = [
  ...AREAS.flatMap(([name, area]) => [{ name: `${name}・昼`, area }, { name: `${name}・夜`, area, night: true }]),
  { name: "公園・昼", ...PARK },
  { name: "公園・夜", ...PARK, night: true },
  { name: "住宅地・夜", area: "meadow", at: [34, -21], look: [16, -31], night: true },
  { name: "大通り・夜", area: "meadow", at: [-20, -44], look: [20, -46], night: true },
  { name: "商店街・夜", area: "meadow", at: [8, 44], look: [22, 30], night: true },
  { name: "運転中", area: "meadow", driving: true },
  { name: "雨の日", area: "meadow", sky: "rain" },
  { name: "雪の日", area: "meadow", sky: "snow", season: "winter" },
];
