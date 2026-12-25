// 川の見た目。長いので、区切りごとに作る。橋もここに置く。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BRIDGE_PILLARS, BRIDGE, BRIDGE_TERRAIN, nearBridge, nearestOnRiver, onRiver, RIVER } from "../river.ts";
import { plainGround } from "../snowy-ground.js";
import { place, Sculpture } from "../style.js";
import { water } from "../water-surface.js";
import { ribbon } from "./ground.js";
import { ball, bead, DARK_WOOD, plank, rod, WOOD } from "./shapes.js";

const SHORE = 1.6;
// 通路の道（props/ground.js）より上に水を張り、橋の下に道が透けないようにする
const HEIGHTS = { bank: 0.022, shallow: 0.028, deep: 0.034 };
const STONES = ["#b9b3a6", "#a7a196", "#cbc5b6"];
// 岸に並ぶ数が多く、手のひらほどにしか映らないので、町の岩より粗くする
const pebble = new THREE.SphereGeometry(1, 7, 5);
// 柳は房を重ねて描くので、1つずつは粗くても丸く見える
const foliage = new THREE.SphereGeometry(1, 9, 6);
const PETALS = ["#f3a6b4", "#fff3c4", "#c3aee6", "#ffffff"];

/** from から to までの川の点。区切りのつなぎ目にすき間が出ないよう、両端の点も入れる。 */
const pointsBetween = (from, to) => RIVER.points.filter((_, i) => RIVER.lengths[i] >= from - 4 && RIVER.lengths[i] <= to + 4);

/** 岸に置く物。side は海へ向かって左が1。out は水ぎわからの距離で、負なら水の中。 */
function ashore(along, side, out) {
  const { x, z, heading } = onRiver(along);
  const half = RIVER.points[Math.max(0, RIVER.lengths.findIndex((length) => length >= along))].half;
  const reach = (half + out) * side;
  return { x: x + Math.cos(heading) * reach, z: z - Math.sin(heading) * reach, heading };
}

function reeds(s, { x, z }, seed) {
  for (let i = 0; i < 5; i++) {
    const [dx, dz] = [Math.cos(i * 2.4 + seed) * 0.28, Math.sin(i * 2.4 + seed) * 0.28];
    const h = 0.75 + ((i * 7 + seed) % 5) * 0.12;
    s.add(rod(0.02, 0.035, h, 4), "#86a862", [x + dx, h / 2, z + dz], { rotate: [dz * 0.4, 0, -dx * 0.4] });
    if (i % 2) s.add(rod(0.055, 0.055, 0.24, 6), "#a87b52", [x + dx * 1.2, h + 0.04, z + dz * 1.2]);
  }
}

function willow(s, { x, z }, seed) {
  const h = 2.6 + (seed % 3) * 0.4;
  s.add(rod(0.16, 0.26, h, 7), "#94765a", [x, h / 2, z]);
  s.add(foliage, "#a3c777", [x, h + 0.5, z], { scale: [1.5, 1.1, 1.5] });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + seed;
    s.add(foliage, i % 2 ? "#93bb6b" : "#b1d184", [x + Math.cos(a) * 1.25, h - 0.15 - (i % 3) * 0.18, z + Math.sin(a) * 1.25], { scale: [0.5, 1.05, 0.5] });
  }
}

/** 岸の草、石、花、木。何もない岸が続かないよう、決まった間で必ず置く。 */
function dressBanks(from, to, group, clear) {
  const s = new Sculpture();
  for (let along = from; along < to; along += 2.6) {
    for (const side of [1, -1]) {
      const n = Math.round(along * 3 + (side + 1) * 11);
      const at = (out) => ashore(along + ((n * 7) % 10) * 0.12, side, out);
      const spot = at(0.35 + (n % 4) * 0.2);
      if (nearBridge(spot) || clear(spot)) continue;
      if (n % 5 < 2) reeds(s, at(-0.15), n);
      else if (n % 5 < 4) {
        const size = 0.22 + (n % 3) * 0.1;
        s.add(pebble, STONES[n % 3], [spot.x, size * 0.4, spot.z], { scale: [size * 1.3, size * 0.8, size], rotate: [0, n, 0] });
        s.add(pebble, STONES[(n + 1) % 3], [spot.x + 0.4, size * 0.2, spot.z + 0.2], { scale: [size * 0.7, size * 0.5, size * 0.6] });
      } else {
        for (let i = 0; i < 4; i++) {
          const [x, z] = [spot.x + Math.cos(i * 2.4) * 0.35, spot.z + Math.sin(i * 2.4) * 0.35];
          s.add(rod(0.015, 0.02, 0.3, 4), "#7d9f5c", [x, 0.15, z]);
          s.add(bead, PETALS[(n + i) % 4], [x, 0.33, z], { scale: [0.09, 0.06, 0.09] });
        }
      }
      const tree = at(3);
      if (n % 7 === 0 && !clear(tree)) willow(s, tree, n);
    }
  }
  if (s.parts.length) place(s.geometry(), group, { ink: "#6f7f58" });
}

/**
 * 岸の飾り。clear は、置かない所か。
 * @param {(spot: import("../movement.ts").Point) => boolean} [clear]
 */
export function createBanks(from, to, clear = () => false) {
  const group = new THREE.Group();
  dressBanks(from, to, group, clear);
  return group;
}

/** 水車の里の水路が、川へ注ぐまでの流れ。from は里の囲いの外へ出る所。 */
function brookFrom(from) {
  const { x, z } = nearestOnRiver(from);
  // 下流へ曲げながら注ぐ。まっすぐ突き当てると、流れ込む水に見えない
  const mouth = { x: x + (from.x - x) * 0.15, z: z + 4 };
  const points = Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    return { x: from.x + (mouth.x - from.x) * t, z: from.z + (mouth.z - from.z) * t * t, half: 1 + t * t * 0.9 };
  });
  // 川の岸の砂より上、川の浅瀬より下に張ると、注ぎ口が川の水とつながって見える
  return {
    bank: ribbon(points, (p) => p.half + 0.4, 0.1).translate(0, HEIGHTS.bank - 0.004, 0),
    shallow: ribbon(points, (p) => p.half, 0.06).translate(0, HEIGHTS.bank + 0.003, 0),
  };
}

/**
 * 川全体の、岸の砂と水面。1枚は数百三角形しかないので、区切って隠すより、続けて1回で描くほうが軽い。
 * @param {[number, number][]} stretches 岸の線のゆらぎをそろえる区切り
 * @param {import("../movement.ts").Point} [outlet] 里の水路の出口
 */
export function createWater(stretches, outlet) {
  const group = new THREE.Group();
  const brook = outlet && brookFrom(outlet);
  const whole = (half, wobble, y, extra) => mergeGeometries([
    ...stretches.map(([from, to]) => ribbon(pointsBetween(from, to), half, wobble).translate(0, y, 0)), ...(extra ? [extra] : []),
  ]);
  const bank = new THREE.Mesh(whole((p) => p.half + SHORE * 0.5, 0.35, HEIGHTS.bank, brook?.bank), plainGround("#dccb9f"));
  bank.receiveShadow = true;
  group.add(bank);
  water(whole((p) => p.half, 0, HEIGHTS.shallow, brook?.shallow), "#a5e0e6", 0, group);
  water(whole((p) => p.half - 1.3, 0.3, HEIGHTS.deep), "#74cbdc", 0, group);
  return group;
}

/** 草原から森への通路にかかる、木の太鼓橋。 */
export function createBridge() {
  const group = new THREE.Group();
  const { reach, half, x, z } = BRIDGE;
  const { heightAt } = BRIDGE_TERRAIN;
  const s = new Sculpture();
  const boards = 44;
  const step = (reach * 2) / boards;
  for (let i = 0; i < boards; i++) {
    const at = -reach + step * (i + 0.5);
    const tilt = Math.atan2(heightAt(at + step / 2, 0) - heightAt(at - step / 2, 0), step);
    // 足もとの高さに板の表を合わせる
    s.add(new THREE.BoxGeometry(step * 1.06, 0.12, half * 2), i % 2 ? "#d3a271" : "#c99663", [at, heightAt(at, 0) - 0.045, 0], { rotate: [0, 0, tilt] });
  }
  for (const side of [1, -1]) {
    const edge = side * (half + 0.05);
    const posts = 9;
    for (let i = 0; i <= posts; i++) {
      const at = -reach + (reach * 2 * i) / posts;
      const y = heightAt(at, 0);
      s.add(plank(0.2, 0.95, 0.2, 0.04), DARK_WOOD, [at, y + 0.42, edge]);
      s.add(ball, "#f3c96b", [at, y + 0.96, edge], { scale: [0.13, 0.13, 0.13] });
      if (i === posts) break;
      const next = -reach + (reach * 2 * (i + 1)) / posts;
      const rise = heightAt(next, 0) - y;
      const length = Math.hypot(next - at, rise);
      for (const up of [0.42, 0.76]) {
        s.add(plank(length, 0.1, 0.1, 0.03), WOOD, [(at + next) / 2, y + rise / 2 + up, edge], { rotate: [0, 0, Math.atan2(rise, next - at)] });
      }
    }
  }
  // 舟が真ん中を通れるよう、柱は水ぎわだけに立てる
  for (const pillar of BRIDGE_PILLARS) {
    const h = heightAt(pillar.x - x, 0);
    s.add(rod(0.2, 0.24, h, 8), DARK_WOOD, [pillar.x - x, h / 2 - 0.05, pillar.z - z]);
  }
  place(s.geometry(), group);
  group.position.set(x, 0, z);
  return group;
}

/** 岸に着く小さな桟橋。to は水の上の先、from は陸の側。 */
export function createJetty({ from, to }) {
  const s = new Sculpture();
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const boards = Math.ceil(length / 0.42);
  for (let i = 0; i < boards; i++) {
    s.add(plank(1.7, 0.09, 0.38, 0.03), i % 2 ? "#cf9d6b" : "#c18d5b", [0, 0.075, (i + 0.5) * (length / boards)]);
  }
  for (const side of [-0.8, 0.8]) {
    for (const along of [length * 0.55, length - 0.15]) s.add(rod(0.09, 0.11, 0.75, 8), DARK_WOOD, [side, 0.3, along]);
  }
  s.add(rod(0.05, 0.05, 1.5, 8), DARK_WOOD, [0.8, 0.75, length - 0.15]);
  s.add(ball, "#ffd86b", [0.8, 1.55, length - 0.15], { scale: [0.17, 0.2, 0.17] });
  const group = new THREE.Group();
  place(s.geometry(), group);
  group.position.set(from.x, 0, from.z);
  group.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
  return group;
}
