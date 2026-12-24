// 広さを試す版（area-sizes.ts の TRIAL）だけに置く、仮の外周の道と木立。広げた所まで車で行って、広さを確かめるためのもの。
// 町の中身を広さに合わせて作ったら、その町の行をここから消す。
import { BASE, TRIAL, type TownId } from "../area-sizes.ts";
import { createNetwork, halfOf, networkOf } from "../layout.ts";
import { clearOf, scatter } from "../scenery.ts";
import type { Point } from "../movement.ts";

/** 外周の道から、町の端まで。 */
const MARGIN = 12;
type Links = (readonly [from: string, to: string, bend: number])[];
interface Plan { nodes: Record<string, number[]>; links: Links; exits?: Record<string, string>; grows?(p: Point): boolean }

// 角の名前。r は中心から外周の道まで。時計回りにつなぐと、正のふくらみが外側を向く
const corners = (r: number) => {
  // 囲いの茂みは角が丸いので、辺と同じ所まで出すと道にかかる
  const c = (r + MARGIN) * 0.7;
  return { nw: [-c, -c], ne: [c, -c], se: [c, c], sw: [-c, c] };
};
const pick = <K extends string>(all: Record<K, number[]>, ...names: K[]) => Object.fromEntries(names.map((name) => [name, all[name]]));
const BEND = 1.5;
const round = (...names: string[]): Links => names.slice(1).map((name, i) => [names[i], name, BEND] as const);

/** gate が新しい入口。元の入口 entry へまっすぐつなぐ。 */
const PLANS: Partial<Record<TownId, (r: number, entry: Point, nodes: Record<string, Point>) => Plan>> = {
  forest: (r, entry, { north }) => ({
    nodes: { ...corners(r), gate: [r, entry.z], top: [north.x, -r] }, exits: { north: "top" },
    links: [...round("gate", "se", "sw", "nw", "top", "ne", "gate"), ["gate", "entry", 0], ["top", "north", 0]],
  }),
  field: (r, entry, { north }) => ({
    // 入口の道が短いと、両側から来た車が向き合ったまま動けなくなる
    nodes: { ...corners(r), gate: [entry.x, r + 1], top: [north.x, -r] }, exits: { north: "top" },
    links: [...round("gate", "sw", "nw", "top", "ne", "se", "gate"), ["gate", "entry", 0], ["top", "north", 0]],
  }),
  festival: (r, entry) => ({
    nodes: { ...corners(r), gate: [-r, entry.z] }, links: [...round("gate", "nw", "ne", "se", "sw", "gate"), ["gate", "entry", 0]],
  }),
  // 南は海なので、東西の浜で止めて、いまの道へ戻す
  beach: (r, entry, { southeast, southwest }) => ({
    nodes: { ...pick(corners(r), "nw", "ne"), gate: [entry.x, -r], east: [r, southeast.z], west: [-r, southwest.z] },
    links: [...round("west", "nw", "gate", "ne", "east"), ["gate", "entry", 0], ["east", "southeast", 0], ["southwest", "west", 0]],
    grows: ({ z }) => z < -4,
  }),
  // 東は水路が川へ抜けるので、南の入口から西を回って北の道へ戻す
  village: (r, entry, { north }) => ({
    nodes: { ...pick(corners(r), "nw", "sw"), gate: [entry.x, r], top: [north.x, -r] },
    links: [...round("gate", "sw", "nw", "top"), ["gate", "entry", 0], ["top", "north", 0]],
    grows: ({ x, z }) => x < 20 || z < -8,
  }),
};

export function trialRoads<Area extends { id: string; [extra: string]: any }>(area: Area): Area {
  const plan = PLANS[area.id as TownId];
  const half = halfOf(area);
  const before = BASE[area.id as TownId];
  if (!TRIAL || !plan || half <= before) return area;
  const { nodes, links, exits, grows = () => true } = plan(half - MARGIN, area.nodes[area.entry], area.nodes);
  const kept = Object.fromEntries(Object.entries(area.nodes as Record<string, Point>).map(([id, { x, z }]) => [id, [x, z]]));
  const added = createNetwork({ ...kept, ...nodes }, links);
  const network = networkOf(added.nodes, [...area.roads, ...added.roads]);
  const plants = added.roads.reduce((left, { points }) => left.filter((p) => p.fence).concat(clearOf(left.filter((p) => !p.fence), points)), area.plants);
  const grove = scatter({ ...network, half, circuits: area.circuits, landmarks: area.landmarks }, [
    { kind: "tree", count: 40, r: 1, solid: 0.35 }, { kind: "bush", count: 30, r: 0.9 },
  ], plants).filter((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) > before && grows(p));
  return { ...area, ...network, entry: "gate", ...(exits && { exits }), plants: [...plants, ...grove] };
}
