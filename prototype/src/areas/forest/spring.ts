// 泉の形と、座る切り株。座標は泉の中心から。描画に依存しない。
import type { Point } from "../../movement.ts";

/** 水面の半径。 */
export const SPRING_RADIUS = 3.6;
/** これより内側は深いので入れない。外側の浅瀬は、歩いて入ると水がはねる。 */
export const DEEP_RADIUS = 2.4;

/** 切り株の上の面の高さ。 */
export const SEAT_HEIGHT = 0.3;
/** 水辺の切り株。住人の散歩道（半径5.5m前後）より内側に置く。 */
export const SEATS = [0.5, 1.6, 2.7, 3.8].map((angle) => ({ x: Math.sin(angle) * 4.3, z: Math.cos(angle) * 4.3, r: 0.32 }));

export const inShallows = (center: Point, p: Point) => Math.hypot(p.x - center.x, p.z - center.z) < SPRING_RADIUS - 0.2;
