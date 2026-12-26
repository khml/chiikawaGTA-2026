import { HALF_SIZE, PASSAGE_LENGTH, PASSAGE_ROAD_HALF, ROAD_WIDTH, roadHalfOf, SIDES } from "./layout.ts";
import { PICK_COLOR, SHOP_COLOR, START_COLOR, TARGET_COLOR } from "./markers.js";
import { RIVER } from "./river.ts";
import { isTouchMode } from "./touch.js";

export const LAND = "#c4dd9b";
const DETAIL = 5;
const LANDMARK_COLORS = { pudding: "#f6a83f", taiyaki: "#d99a4a", stall: "#f3a6b4", hut: "#62c5d3", bookshop: "#4f8f7a", table: "#b9805a" };

/** 地図に出す四角。エリアにいる間は動かさず、通路を進むにつれて次のエリアの中心と広さへ滑らせる。 */
export function mapWindow(p, areas) {
  const hub = areas.find(({ side }) => !side);
  let shown = { x: hub.center.x, z: hub.center.z, half: hub.half };
  // 中心から先へ、通り抜けた通路を順にたどる
  for (let from = hub; from;) {
    let next = null;
    let furthest = 0;
    for (const area of areas.filter((area) => area.side && (areas.find(({ id }) => id === area.beyond) ?? hub) === from)) {
      const { x, z } = SIDES[area.side];
      const beyond = (p.x - from.center.x) * x + (p.z - from.center.z) * z - from.half;
      if (beyond <= furthest) continue;
      furthest = beyond;
      next = area;
    }
    if (next) {
      const t = Math.min(1, furthest / PASSAGE_LENGTH);
      const mix = (a, b) => a + (b - a) * t;
      shown = { x: mix(from.center.x, next.center.x), z: mix(from.center.z, next.center.z), half: mix(from.half, next.half) };
    }
    from = next;
  }
  return shown;
}

export const ROUTE_COLOR = "#f2600c";

/** 道案内の線。screen は町の点を画布の [x, y] にする。 */
export function drawRoute(c, points, screen, width) {
  if (!points) return;
  c.save();
  c.lineCap = c.lineJoin = "round";
  c.beginPath();
  points.forEach((p) => c.lineTo(...screen(p)));
  for (const [color, size] of [["#fff", width + 4], [ROUTE_COLOR, width]]) {
    c.strokeStyle = color;
    c.lineWidth = size;
    c.stroke();
  }
  c.restore();
}

/** 上を北に固定した地図。ふだんはPCが今いるエリア、タッチが自分の周りを出し、押すと世界全体に切り替える。 */
export class Minimap {
  constructor(canvas, world) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.world = world;
    this.wide = false;
    /** 遊びが足す印 [{ x, z, color, size }]。 */
    this.pins = [];
    /** 道案内の { points, goal }。pins は遊びが丸ごと入れ替えるので、別に持つ。 */
    this.route = null;
    canvas.addEventListener("click", () => (this.wide = !this.wide));

    const reach = Math.max(...world.bounds.flatMap((b) => [-b.minX, b.maxX, -b.minZ, b.maxZ]));
    this.reach = reach + HALF_SIZE;
    this.base = document.createElement("canvas");
    this.base.width = this.base.height = this.reach * 2 * DETAIL;
    const c = this.base.getContext("2d");
    c.scale(DETAIL, DETAIL);
    c.translate(this.reach, this.reach);
    c.fillStyle = LAND;
    c.fillRect(-this.reach, -this.reach, this.reach * 2, this.reach * 2);
    c.lineCap = c.lineJoin = "round";
    if (world.river) this.paintRiver(c);
    for (const area of world.areas) this.paint(c, area);
  }

  paintRiver(c) {
    c.strokeStyle = "#8fd0e2";
    RIVER.points.slice(1).forEach((p, i) => {
      const from = RIVER.points[i];
      c.lineWidth = p.half * 2;
      c.beginPath();
      c.moveTo(from.x, from.z);
      c.lineTo(p.x, p.z);
      c.stroke();
    });
  }

  paint(c, area) {
    const disc = (x, z, rx, rz, color) => {
      c.beginPath();
      c.ellipse(x, z, rx, rz, 0, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
    };
    const { center, half } = area;
    c.fillStyle = area.mapColor;
    c.fillRect(center.x - half, center.z - half, half * 2, half * 2);
    c.save();
    c.translate(center.x, center.z);
    area.paintMap?.(c, disc);
    c.restore();
    c.strokeStyle = "#f3e2c0";
    for (const road of [...area.roads, ...area.passages.map((points) => ({ points }))]) {
      const { points } = road;
      c.lineWidth = roadHalfOf(road) * 2;
      c.beginPath();
      points.forEach((p) => c.lineTo(p.x, p.z));
      c.stroke();
    }
    // となりのエリアへの通路は、町の道より広く描く
    c.lineWidth = PASSAGE_ROAD_HALF * 2;
    c.lineCap = "butt";
    for (const points of area.passages) {
      c.beginPath();
      points.filter((p) => Math.max(Math.abs(p.x - center.x), Math.abs(p.z - center.z)) > half - 2)
        .forEach((p) => c.lineTo(p.x, p.z));
      c.stroke();
    }
    c.lineCap = "round";
    area.ponds.forEach(({ x, z, rx, rz }) => disc(x, z, rx, rz, "#8fd0e2"));
    area.plants.filter(({ kind }) => kind === "bush" || kind === "tree").forEach(({ x, z, r }) => disc(x, z, r, r, "#8dba74"));
    area.landmarks.forEach(({ kind, x, z, r, color }) => disc(x, z, r, r, color ?? LANDMARK_COLORS[kind] ?? "#b9805a"));
  }

  dot(p, radius, color) {
    const c = this.context;
    c.beginPath();
    c.arc((p.x - this.left) * this.scale, (p.z - this.top) * this.scale, radius, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = "#fff";
    c.stroke();
  }

  draw({ player, heading, friends, parked, traffic, board }) {
    const c = this.context;
    // タッチの画面の地図は丸く切り抜くので四隅が見えない。世界全体は円に収まるまで引き、
    // ふだんは自分を中心にする（エリアを中心にしたままだと、隅にいる自分が消える）
    const round = isTouchMode();
    const shown = mapWindow(player, this.world.areas);
    const span = this.wide ? this.reach * 2 * (round ? Math.SQRT2 : 1) : (round ? HALF_SIZE : shown.half) * 2;
    const center = round ? player : shown;
    this.scale = this.canvas.width / span;
    this.left = (this.wide ? 0 : center.x) - span / 2;
    this.top = (this.wide ? 0 : center.z) - span / 2;
    c.fillStyle = LAND;
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    c.drawImage(this.base, (this.left + this.reach) * DETAIL, (this.top + this.reach) * DETAIL, span * DETAIL, span * DETAIL,
      0, 0, this.canvas.width, this.canvas.height);
    // 丸い地図は小さく表示するので、点を大きく描く
    const small = (this.wide ? 0.7 : 1) * (round ? 1.3 : 1);
    this.world.areas.forEach(({ shop }) => shop && this.dot(shop, 10 * small, SHOP_COLOR));
    traffic.forEach((car) => this.dot(car, 6 * small, "#5b5f66"));
    parked.forEach((car) => this.dot(car.state, 8 * small, car.color));
    friends.forEach((friend) => this.dot(friend, 6 * small, "#ffffff"));
    // 地図の外にある目的地は、向かう方角が分かるよう端に寄せて描く
    const inset = 13 / this.scale;
    const inside = (v, from) => Math.max(from + inset, Math.min(from + span - inset, v));
    const middle = { x: this.left + span / 2, z: this.top + span / 2 };
    const edge = (t) => {
      if (!round) return { x: inside(t.x, this.left), z: inside(t.z, this.top) };
      const [dx, dz] = [t.x - middle.x, t.z - middle.z];
      const k = Math.min(1, (span / 2 - inset) / Math.hypot(dx, dz));
      return { x: middle.x + dx * k, z: middle.z + dz * k };
    };
    board.targets.filter((t) => !t.hidden).forEach((t) => (t.kind === "picked" ? this.dot(edge(t), 12 * small, PICK_COLOR)
      : this.dot(edge(t), (t.kind ?? board.stage?.kind ? 5 : 11) * small, board.active ? TARGET_COLOR : START_COLOR)));
    this.pins.forEach((pin) => this.dot(edge(pin), pin.size * small, pin.color));
    if (this.route) {
      drawRoute(c, this.route.points, (p) => [(p.x - this.left) * this.scale, (p.z - this.top) * this.scale], 5 * small);
      this.dot(edge(this.route.goal), 10 * small, ROUTE_COLOR);
    }

    c.save();
    c.translate((player.x - this.left) * this.scale, (player.z - this.top) * this.scale);
    c.rotate(Math.PI - heading);
    c.beginPath();
    c.moveTo(0, -17);
    c.lineTo(12, 13);
    c.lineTo(0, 6);
    c.lineTo(-12, 13);
    c.closePath();
    c.fillStyle = "#2563eb";
    c.fill();
    c.strokeStyle = "#fff";
    c.lineWidth = 2;
    c.stroke();
    c.restore();
  }
}
