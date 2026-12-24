// 広げた海辺の外側に置く、休む所と目印。どこに立っても近くに何かがあるように散らす。座標は町の中心が原点。

/** r は当たり判定の半径。face は正面の向き。 */
export interface Ornament { kind: "bench" | "shell" | "driftwood" | "skiff" | "floats" | "streamer"; x: number; z: number; r: number; face: number }

const RADIUS: Record<Ornament["kind"], number> = { bench: 0.8, shell: 0.8, driftwood: 0.9, skiff: 1.3, floats: 0.6, streamer: 0.35 };

const at = (kind: Ornament["kind"], x: number, z: number, face = 0): Ornament => ({ kind, x, z, r: RADIUS[kind], face });

export const ORNAMENTS: Ornament[] = [
  at("streamer", -42, -42), at("bench", -27, -45, 0.2), at("shell", -13, -36), at("floats", 13, -42),
  at("driftwood", 27, -36, 0.8), at("streamer", 42, -42), at("bench", 14, -52, -0.3), at("driftwood", -14, -52, 2.1),
  at("floats", -52, -28), at("shell", 52, -28), at("bench", -37, -8, 1.6), at("skiff", 52, -6, 0.4),
  at("shell", -53, 6), at("bench", 36, -4, -1.4), at("streamer", 52, 11), at("skiff", 48, 11, 1.9),
];
