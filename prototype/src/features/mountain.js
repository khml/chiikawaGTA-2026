// 山の上からの眺め、町をながめる望遠鏡、山の季節の飾り。
import { glints } from "../materials.js";
import { groundAt } from "../terrain.ts";

// この高さから遠くを見せ始め、頂上で見せ切る
const VIEW_FROM = 2;
const VIEW_FULL = 7;
// 町は200m先にある。頂上では霧の始まりと終わりをこの倍率で遠ざけ、カメラの奥行きも伸ばす
const FOG = { near: 4, far: 3, most: 460 };
const EXTRA_DEPTH = 140;
const WINDOW_HEIGHT = 1.6;
const SCOPE_REACH = 1.3;
const SCOPE_EYE = 2.4;
// 町のある南を向き、少しだけ見下ろす
const SCOPE_VIEW = { yaw: Math.PI, pitch: 0.06, target: null };
const SCOPE_ZOOM = 2.6;
// カメラを目の所に保つため、注視点を目のすぐ先に置く
const SCOPE_ARM = 0.6;

/** 遠くの簡略な町は灯りを持たないので、建物の所に窓明かりの点を置く。 */
function farWindows(view) {
  const { area: { local } } = view;
  const spots = [...local.landmarks, ...(local.outskirts?.houses ?? []), ...(local.outskirts?.lamps ?? [])];
  if (!spots.length) return null;
  const { sprite } = glints(new Float32Array(spots.flatMap(({ x, z }) => [x, WINDOW_HEIGHT, z])), { color: "#ffcf73", size: 1.3, fog: false });
  sprite.visible = false;
  view.whenBuilt(({ far }) => far.add(sprite));
  return sprite;
}

export function create(town) {
  const index = town.world.areas.findIndex((area) => area.id === "mountain");
  if (index < 0) return { id: "mountain" };
  const view = town.views[index];
  const { camera, view: view_ } = town;
  const depth = camera.far;
  const windows = town.views.filter((other) => other !== view).map(farWindows).filter(Boolean);
  let dressed;
  const { center, local } = town.world.areas[index];
  const mark = local.landmarks.find(({ kind }) => kind === "scope");
  const scope = { x: center.x + mark.x, z: center.z + mark.z };
  /** のぞいている間だけある、のぞく前の視点。 */
  let peek = null;

  const near = ({ x, z }) => Math.hypot(x - scope.x, z - scope.z) < SCOPE_REACH + mark.r;

  function look() {
    town.around.showAll();
    peek = { yaw: view_.yaw, pitch: view_.pitch, fov: camera.fov };
    Object.assign(view_, SCOPE_VIEW);
    town.say("町のほうが見えるよ");
  }

  function stop() {
    if (!peek) return;
    const { fov, ...before } = peek;
    peek = null;
    Object.assign(view_, before, { target: null });
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  // 画面の向きが変わると camera.js が画角を決め直すので、戻す先もそれに合わせる
  addEventListener("resize", () => peek && (peek.fov = camera.fov));

  function dress() {
    const season = town.features.get("weather")?.season ?? "spring";
    if (season === dressed) return;
    dressed = season;
    view.whenBuilt(({ detail }) => detail.userData.season?.(season));
  }

  /** 天気が霧を決めたあとに呼ぶ。 */
  function settle() {
    dress();
    const { x, z } = town.leader.position;
    const rise = Math.max(0, Math.min(1, (groundAt(x, z) - VIEW_FROM) / (VIEW_FULL - VIEW_FROM)));
    const { fog } = town.scene;
    // 天気（features/weather.js）が毎回決め直すので、掛けても重ならない
    fog.near *= 1 + (FOG.near - 1) * rise;
    fog.far = Math.min(Math.max(FOG.most, fog.far), fog.far * (1 + (FOG.far - 1) * rise));
    const far = Math.round(depth + EXTRA_DEPTH * rise);
    if (camera.far !== far) {
      camera.far = far;
      camera.updateProjectionMatrix();
    }
    const lit = rise > 0 && town.night > 0.5;
    for (const sprite of windows) sprite.visible = lit;
    if (!peek) return;
    if (!near(town.leader.position) || town.driving) return stop();
    if (camera.fov !== peek.fov / SCOPE_ZOOM) {
      camera.fov = peek.fov / SCOPE_ZOOM;
      camera.updateProjectionMatrix();
    }
  }

  return {
    id: "mountain",
    settle,
    close: stop,
    target({ x, z, indoors }) {
      if (indoors || town.driving || !near({ x, z })) return null;
      return { gap: Math.hypot(x - scope.x, z - scope.z) - mark.r, label: "町をながめる", use: look };
    },
    get busy() {
      return peek ? { label: "ながめるのをやめる", use: stop } : null;
    },
    get shot() {
      if (!peek) return null;
      const reach = SCOPE_ARM * Math.cos(view_.pitch);
      return {
        focus: {
          x: scope.x - Math.sin(view_.yaw) * reach,
          y: groundAt(scope.x, scope.z) + SCOPE_EYE - SCOPE_ARM * Math.sin(view_.pitch),
          z: scope.z - Math.cos(view_.yaw) * reach,
        },
        distance: SCOPE_ARM,
      };
    },
  };
}

/** 展望台（features/tower.js）と同じく、天気が霧を決めた後に並べる。 */
export function createSettle(town) {
  return { id: "mountain-settle", step: () => town.features.get("mountain").settle?.() };
}
