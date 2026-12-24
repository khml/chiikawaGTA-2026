// 草原を回るバスの道順と、停留所に置く物の場所。停留所の場所そのものは outskirts.ts の RESERVED.busStops。
import { besideStop } from "../../bus.ts";
import type { Point } from "../../movement.ts";

type Stop = Point & { heading: number };

/** 外周の道を時計回りに通る分かれ目。 */
export const BUS_ROUTE = ["north", "lane-north", "northeast", "lane-east", "east", "southeast", "south", "southwest", "west", "northwest"];

/** 標識と長いすの場所。停留所より道と反対へ離すと、商店街の受け持ちの場所にはみ出る。 */
export const signAt = (stop: Stop) => besideStop(stop, 1.1, 0.4);
export const benchAt = (stop: Stop) => besideStop(stop, -0.5, 0.38);

export const stopSolids = (stops: Stop[]) => stops.flatMap((stop) => [
  { ...signAt(stop), r: 0.15 },
  { ...benchAt(stop), r: 0.45 },
]);
