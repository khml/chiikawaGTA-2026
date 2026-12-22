import { HALF_SIZE, ROAD_WIDTH } from "./layout.js";
import { SHOP_COLOR, START_COLOR, TARGET_COLOR } from "./markers.js";

/** 上を-Z（最初に見える奥の方向）に固定した町の地図。 */
export class Minimap {
  constructor(canvas, area) {
    this.area = area;
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.scale = canvas.width / (HALF_SIZE * 2);
    this.base = document.createElement("canvas");
    this.base.width = canvas.width;
    this.base.height = canvas.height;
    const c = this.base.getContext("2d");
    c.fillStyle = "#c4dd9b";
    c.fillRect(0, 0, canvas.width, canvas.height);
    const disc = (x, z, rx, rz, color) => {
      c.beginPath();
      c.ellipse(this.at(x), this.at(z), rx * this.scale, rz * this.scale, 0, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
    };
    c.lineCap = c.lineJoin = "round";
    c.lineWidth = ROAD_WIDTH * this.scale;
    c.strokeStyle = "#f3e2c0";
    for (const { points } of area.roads) {
      c.beginPath();
      points.forEach((p) => c.lineTo(this.at(p.x), this.at(p.z)));
      c.stroke();
    }
    area.ponds.forEach(({ x, z, rx, rz }) => disc(x, z, rx, rz, "#8fd0e2"));
    area.plants.filter(({ kind }) => kind === "bush" || kind === "tree").forEach(({ x, z, r }) => disc(x, z, r, r, "#8dba74"));
    const colors = { pudding: "#f6a83f", taiyaki: "#d99a4a", stall: "#f3a6b4", hut: "#62c5d3", table: "#b9805a" };
    area.landmarks.forEach(({ kind, x, z, r, color }) => disc(x, z, r, r, color ?? colors[kind]));
  }

  at(value) {
    return (value + HALF_SIZE) * this.scale;
  }

  dot(p, radius, color) {
    const c = this.context;
    c.beginPath();
    c.arc(this.at(p.x), this.at(p.z), radius, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = "#fff";
    c.stroke();
  }

  draw({ player, heading, friends, parked, traffic, board }) {
    const c = this.context;
    c.drawImage(this.base, 0, 0);
    this.dot(this.area.shop, 10, SHOP_COLOR);
    traffic.forEach((car) => this.dot(car, 6, "#5b5f66"));
    parked.forEach((car) => this.dot(car.state, 8, car.color));
    friends.forEach((friend) => this.dot(friend, 6, "#ffffff"));
    board.targets.forEach((t) =>
      this.dot(t, board.stage?.kind === "weed" ? 5 : 11, board.active ? TARGET_COLOR : START_COLOR));

    c.save();
    c.translate(this.at(player.x), this.at(player.z));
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
