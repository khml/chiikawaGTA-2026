// 草原を1周するバス。乗り降りと周りの見方は road-bus.js。
import { createBusModel } from "../areas/meadow/bus-view.js";
import { BUS_ROUTE } from "../areas/meadow/bus.ts";
import { Bus, loopLine } from "../bus.ts";
import { createRoadBus } from "../road-bus.js";

export function create(town) {
  const area = town.areas[0];
  const places = area.outskirts?.reserved.busStops;
  if (!places) return { id: "bus" };
  const view = town.views[0];
  const stops = places.map((stop) => ({ ...stop, x: stop.x + area.center.x, z: stop.z + area.center.z }));
  return createRoadBus(town, {
    id: "bus", vehicle: "バス", standName: "バス停", stops, names: BUS_ROUTE, others: "tour-bus",
    bus: new Bus(loopLine(view.traffic.lanes, view.traffic.paths, BUS_ROUTE), stops),
    model: createBusModel(town.scene),
    // 町の車が動いていない間は、バスも止める
    live: () => town.near.includes(view),
  });
}
