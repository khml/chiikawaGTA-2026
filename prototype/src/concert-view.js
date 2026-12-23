// 演奏会の画面。舞台の4体、楽器、客席の住人、曲、流れる印を、依頼の間と直後だけ動かす。
// 決まりは areas/festival/concert.js が決める。
import * as THREE from "three";
import { FRONT, gradeOf, LEAD, PLACES, SEATS, songClock } from "./areas/festival/concert.js";
import { createMusic } from "./music.ts";
import { ball, rod } from "./props/shapes.js";
import { place, Sculpture } from "./style.js";

/** 線の位置（左端からの割合）。右端で現れた印が、ここへ流れてくる。 */
const LINE = 18;
const WORDS = { perfect: "ぴったり！", good: "まあまあ", miss: "はずれ" };
const WORD_SECONDS = 0.6;
/** 演奏のあと、客席が喜んで、できばえを読める秒数。 */
const ENCORE_SECONDS = 3.5;
// 客席は画面の端にいるので、言葉の吹き出しは縦持ちの画面で切れる。音符の数と跳ぶ高さで喜び方を分ける
const PRAISE = {
  great: { title: "だいせいこう！", cheer: "♪♪♪", hop: 0.35 },
  good: { title: "じょうず！", cheer: "♪♪", hop: 0.2 },
  try: { title: "おつかれさま", cheer: "♪", hop: 0.07 },
};
const DRUMS = ["#ef6a5b", "#6fc3df", "#ffd166", "#8fd19e"];
const MAX_LAG = 0.2;

function createDrum(color) {
  const s = new Sculpture();
  s.add(rod(0.2, 0.17, 0.22, 14), color, [0, 0.14, 0]);
  s.add(rod(0.21, 0.21, 0.03, 14), "#fff6e4", [0, 0.26, 0]);
  for (const side of [-1, 1]) {
    s.add(rod(0.015, 0.015, 0.34, 5), "#b98a5a", [side * 0.13, 0.36, -0.06], { rotate: [0.9, 0, side * 0.5] });
    s.add(ball, "#fff6e4", [side * 0.05, 0.45, 0.06], { scale: [0.045, 0.045, 0.045] });
  }
  const group = new THREE.Group();
  place(s.geometry(), group);
  return group;
}

const byId = (id) => document.getElementById(id);

export class ConcertView {
  /** villagersAt(p) は p のあるエリアの住人、walls() は住人がよける物。 */
  constructor({ characters, audio, scene, villagersAt, walls, bounds }) {
    this.characters = characters;
    this.audio = audio;
    this.scene = scene;
    this.villagersAt = villagersAt;
    this.walls = walls;
    this.bounds = bounds;
    this.drums = DRUMS.map(createDrum);
    this.play = null;
    /** 曲の時計を差し替える。画面なしの確認は時間を飛ばして進めるので、音の時計が合わない。 */
    this.now = null;
    this.notes = new Map();
    addEventListener("keydown", (event) => (this.stamp = event.timeStamp), true);
    addEventListener("touchstart", (event) => (this.stamp = event.timeStamp), { capture: true, passive: true });
    document.addEventListener("visibilitychange", () => (document.hidden ? this.clock?.pause() : this.clock?.resume()));
  }

  get active() {
    return Boolean(this.play);
  }

  /** 依頼が進んだあとに呼ぶ。play は受けている依頼の遊び。 */
  watch(play) {
    if (play?.song && play !== this.play) this.open(play);
    else if (this.play && play !== this.play && !this.play.finished) this.close();
  }

  open(play) {
    if (this.play) this.close();
    this.play = play;
    this.encore = ENCORE_SECONDS;
    this.counted = 0;
    this.shownWord = null;
    this.clock = this.now ? songClock(this.now) : songClock(() => performance.now() / 1000, () => this.audio.time);
    // 押してから知らせを処理するまでに描画が挟まると、その分だけ遅く押したことになる
    const lag = () => (this.now || this.stamp === undefined ? 0 : Math.min(MAX_LAG, (performance.now() - this.stamp) / 1000));
    play.begin({ time: this.clock.time, lag });
    this.music = createMusic(this.audio, play.score.notes);
    const { x, z, deck } = play.stage;
    this.audience = this.villagersAt(play.stage);
    this.audience.gather(SEATS.map(([dx, dz]) => ({ x: x + dx, z: z + dz })), { x, z }, this.walls(), this.bounds);
    this.drums.forEach((drum, i) => drum.position.set(x + PLACES[i][0], deck, z + PLACES[i][1] + 0.42));
    // 引くと南のサーカス小屋にカメラが入り、透けた屋根が画面を覆うので、距離は画面の形で変えない
    this.view = { yaw: 0, pitch: 0.5, distance: 6.2, sinceDrag: 0 };
    byId("concert-title").firstElementChild.textContent = `♪ ${play.song.title}（${play.song.pace}）`;
    byId("concert-lane").hidden = false;
    byId("concert-judge").textContent = "";
    byId("concert").hidden = false;
    document.body.classList.add("performing");
  }

  close() {
    const { x, z } = this.play.stage;
    // 舞台は壁なので、上に残すと動けなくなる。開始の場所のまわりへ降ろす
    [...this.onStage ?? []].forEach((character, i) => this.leave(character, x + [0, -1.1, 1.1, 0][i], z + FRONT + (i === 3 ? 0.8 : 0)));
    this.onStage = null;
    this.drums.forEach((drum) => drum.removeFromParent());
    this.music.stop();
    this.audience.disperse();
    this.notes.forEach((note) => note.remove());
    this.notes.clear();
    byId("concert").hidden = true;
    document.body.classList.remove("performing");
    this.play = this.clock = null;
  }

  leave(character, x, z) {
    character.position.set(x, 0, z);
    this.drums[this.characters.indexOf(character)].removeFromParent();
  }

  /** 演奏中の1コマ。performers は舞台に上がる子で、先頭が操作中の子。カメラの見る先と距離を返す。 */
  step(dt, performers) {
    const { play } = this;
    const { x, z, deck } = play.stage;
    const time = play.time();
    this.onStage ??= new Set();
    // 途中で交代や解散をしたら、外れた子は降ろす
    for (const character of this.onStage) {
      if (performers.includes(character)) continue;
      this.leave(character, x - 2.6, z + FRONT);
      this.onStage.delete(character);
    }
    this.drums.forEach((drum) => drum.removeFromParent());
    const hit = play.last && time - play.last.at < 0.2 && play.last.word !== "miss" ? 1 - (time - play.last.at) / 0.2 : 0;
    const bounce = play.finished ? 0 : Math.abs(Math.sin((time / play.score.beat) * Math.PI)) * 0.07;
    performers.forEach((character, i) => {
      const [dx, dz] = PLACES[i];
      this.onStage.add(character);
      character.object.position.set(x + dx, deck + (i ? bounce : hit * 0.18), z + dz);
      character.object.rotation.set(0, 0, 0);
      Object.assign(character, { speed: 0, verticalSpeed: 0, tumbling: 0 });
      character.animate(dt, false);
      const drum = this.drums[this.characters.indexOf(character)];
      drum.position.set(x + dx, deck, z + dz + 0.42);
      drum.scale.y = 1 - (i ? bounce : hit * 0.3);
      this.scene.add(drum);
    });

    if (play.results.length > this.counted) {
      this.counted = play.results.length;
      const recent = play.results.slice(-4).filter((word) => word !== "miss").length;
      this.audience.cheer(recent >= 3 ? PRAISE.good.cheer : null, 0.12);
    }
    if (play.finished) this.finale(dt);
    else {
      this.music.schedule(time);
      this.showLane(time);
    }
    return { focus: { x, y: deck + 0.45, z: z + 0.6 }, distance: this.view.distance };
  }

  finale(dt) {
    const { play } = this;
    const praise = PRAISE[gradeOf(play.rate)];
    this.audience.cheer(praise.cheer, praise.hop);
    const { perfect, good, miss } = play.counts;
    byId("concert-lane").hidden = true;
    byId("concert-judge").textContent = `${praise.title} ぴったり${perfect}・まあまあ${good}・はずれ${miss}`;
    this.encore -= dt;
    if (this.encore <= 0) this.close();
  }

  showLane(time) {
    const lane = byId("concert-lane");
    const shown = new Set();
    for (const { index, ahead } of this.play.markers(time)) {
      if (!this.notes.has(index)) this.notes.set(index, lane.appendChild(document.createElement("b")));
      this.notes.get(index).style.left = `${LINE + (ahead / LEAD) * (100 - LINE)}%`;
      shown.add(index);
    }
    for (const [index, note] of this.notes) {
      if (shown.has(index)) continue;
      note.remove();
      this.notes.delete(index);
    }
    const { last } = this.play;
    byId("concert-judge").textContent = last && time - last.at < WORD_SECONDS ? WORDS[last.word] : "";
  }
}
