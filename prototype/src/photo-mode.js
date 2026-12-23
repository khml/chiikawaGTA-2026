// カメラを構えている間の進め方。町の時間は止めず、操作中のキャラと仲間の向きと姿だけを引き受ける。
import { turnToward } from "./movement.ts";
import { PhotoPanel } from "./photo-panel.js";
import { applyPose, releasePose } from "./pose.js";

// 長い辺を320にすると、12枚でも保存の場所を使い切らない。縦横の比は壁の額に合わせる
const [WIDTH, HEIGHT] = [320, 240];
const QUALITY = 0.8;
// 画面は縦長だと左右が狭いので、4体が並んでも枠に入る距離まで引く
const ALONE_DISTANCE = 4.2;
const TOGETHER_DISTANCE = 6.5;
const TURN_STEP = 0.4;
const ZOOM_STEP = 0.82;
const STILL = 0.15;

/** canvas のうち、枠 box に見えている所を縮めた JPEG にする。 */
function shrink(canvas, box) {
  const scale = canvas.width / canvas.clientWidth;
  const small = Object.assign(document.createElement("canvas"), { width: WIDTH, height: HEIGHT });
  small.getContext("2d").drawImage(canvas,
    box.left * scale, box.top * scale, box.width * scale, box.height * scale, 0, 0, WIDTH, HEIGHT);
  return small.toDataURL("image/jpeg", QUALITY);
}

/**
 * refusal() は、構えられない理由。構えられるなら null。
 * render() は今の場面を描いた canvas を返す。描いた内容は次の処理まで残らないので、その場で読み取る。
 */
export function createPhotoMode({ album, view, characters, together, refusal, say, render, onAlbumChange }) {
  let open = false;
  let pose = null;
  let time = 0;
  let shots = 0;
  let before;
  const zoom = (ratio) => (view.distance = Math.min(9, Math.max(1.8, view.distance * ratio)));
  const turn = (angle) => {
    view.yaw += angle;
    view.sinceDrag = 0;
  };

  const panel = new PhotoPanel(album, {
    onPose(next) {
      pose = pose === next ? null : next;
      panel.showPose(pose);
    },
    onTurn: (side) => turn(side * TURN_STEP),
    onZoom: (side) => zoom(side > 0 ? ZOOM_STEP : 1 / ZOOM_STEP),
    onShoot: shoot,
    onClose: close,
    onAlbumChange,
  });

  function show() {
    const reason = refusal();
    if (reason !== null) return say(reason);
    open = true;
    pose = null;
    before = { distance: view.distance, pitch: view.pitch };
    view.distance = together() ? TOGETHER_DISTANCE : Math.min(view.distance, ALONE_DISTANCE);
    panel.showPose(pose);
    panel.show();
  }

  function close() {
    if (!open) return;
    open = false;
    characters.forEach(releasePose);
    Object.assign(view, before);
    panel.hide();
  }

  function shoot() {
    if (!open || panel.albumOpen) return;
    const box = panel.frame;
    panel.take(shrink(render(), box));
    shots++;
  }

  return {
    get open() { return open; },
    /** シャッターを切った回数。アルバムがいっぱいでも数える。 */
    get shots() { return shots; },
    toggle: () => (open ? close() : show()),
    /** Escape のように、手前の画面から1つずつ閉じる。 */
    cancel: () => (panel.albumOpen ? panel.closeAlbum() : close()),
    shoot,

    /** キャラを動かしたあとに呼ぶ。歩いている仲間は、着いてから向きと姿を変える。 */
    step(dt, leader, friends) {
      if (!open) return;
      time += dt;
      const subjects = [leader, ...friends];
      for (const c of characters) {
        if (!subjects.includes(c) || c.tumbling > 0 || (c !== leader && c.speed > STILL)) {
          releasePose(c);
          continue;
        }
        c.object.rotation.y = turnToward(c.object.rotation.y, view.yaw, dt * 8);
        // 水の中では、泳ぐ姿のままにする
        applyPose(c, c.swimming ? null : pose, time);
        if (pose === "jump") c.jump();
      }
    },
  };
}
