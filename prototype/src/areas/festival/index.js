import { festival as area } from "./area.ts";
import { balloonMarker, build, flagMarker, goalMarker, nextFlagMarker } from "./view.js";

export const festival = {
  ...area,
  build,
  // 目印の名前は全エリアでまとめて引くので、エリア名を付けて衝突を避ける
  markers: { festivalFlag: flagMarker, festivalGoal: goalMarker, festivalNext: nextFlagMarker, festivalBalloon: balloonMarker },
};
