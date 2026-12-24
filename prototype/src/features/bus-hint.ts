// 乗り場に初めて近づいたときの、乗り方の案内。バスが乗れる物だと気づかれにくいので、1度だけ知らせる。
import { openDrawer } from "../drawer.ts";

const NEAR_METERS = 6;

export function create(town) {
  const drawer = openDrawer(town.storage, "bus");
  const stands = ["bus", "tour-bus"].flatMap((id) => town.features.get(id)?.stands ?? []);
  let told = drawer.read()?.told === true;
  return {
    id: "bus-hint",
    every: 0.5,
    step(dt, { indoors, paused }) {
      if (told || indoors || paused || town.occupied) return;
      const { x, z } = town.leader.position;
      if (!stands.some((stop) => Math.hypot(stop.x - x, stop.z - z) < NEAR_METERS)) return;
      told = true;
      drawer.write({ told });
      town.say("バス停だよ。バスは無料。来たら乗って、好きな所で降りられるよ");
    },
  };
}
