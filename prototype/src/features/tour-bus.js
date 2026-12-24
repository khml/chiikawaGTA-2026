// 草原と、となりの4つの町を1周する町めぐりバス。線と乗り場は tour.ts、乗り降りと周りの見方は road-bus.js。
import * as THREE from "three";
import { busStopSigns, createBusModel } from "../areas/meadow/bus-view.js";
import { Bus } from "../bus.ts";
import { createRoadBus } from "../road-bus.js";
import { HUB_RING, TOUR_SPEED, tourLine, tourStops } from "../tour.ts";

const PAINT = "#f0a35e";

export function create(town) {
  const line = tourLine(town.areas);
  if (!line) return { id: "tour-bus" };
  const stops = tourStops(town.areas);
  const signs = new THREE.Group();
  busStopSigns(stops, signs, PAINT);
  town.scene.add(signs);
  return createRoadBus(town, {
    id: "tour-bus", vehicle: "町めぐりバス", standName: "町めぐりバス", stops, names: HUB_RING.slice(0, -1), others: "bus",
    // 草原で待つ人が多いので、草原の北口から走り出す
    bus: new Bus(line, stops, stops.findIndex(({ id }) => id === "tour-north"), TOUR_SPEED),
    model: createBusModel(town.scene, PAINT),
    // 町から町へ渡るので、近くの町だけが動いている間も、止めずに走らせる
    live: () => true,
  });
}
