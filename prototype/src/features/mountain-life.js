// 山の住人を掲示板に出す。山の池の水面は、起動を延ばさないように、近づいてから作る。
import { pondWater } from "../props/ground.js";
import { addResidentRows } from "./resident-rows.js";

// 頂上の広場から見下ろす前に、水が張ってあるようにする
const POND_NEAR = 60;

export function create(town) {
  const view = town.views.find(({ area }) => area.id === "mountain");
  let dry = view?.area.local.ponds ?? [];

  function fill() {
    if (!dry.length) return;
    const { x, z } = town.leader.position;
    const { center } = view.area;
    const near = (pond) => Math.hypot(x - center.x - pond.x, z - center.z - pond.z) < POND_NEAR;
    for (const pond of dry.filter(near)) pondWater(pond, view.detail);
    dry = dry.filter((pond) => !near(pond));
  }

  addResidentRows(town, "mountain", "山の住人");

  return { id: "mountain-life", step: fill };
}
