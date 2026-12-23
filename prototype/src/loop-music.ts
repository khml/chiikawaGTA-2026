// 町の曲を繰り返し鳴らし、替えるときは音量を交差させる。
// 演奏会の music.ts は1回きりの曲を呼ぶ側の時計に合わせる部品なので、分けている。
import type { Tune, TuneNote } from "./town-tunes.ts";

// 描画の遅いコマを挟んでも途切れないだけ、先の音まで予約する
const AHEAD = 1;

interface Port { context: BaseAudioContext; out: GainNode }
/** 音の出口。audio.js の createAudio が返す物の一部。time は音の時計で、鳴らせない間は null。 */
interface Outlet { open(): Port | null; time: number | null }
/** 鳴っている曲1つ。origin は曲の始めの時刻、ramp は音量の割合の移り変わり。 */
interface Voice {
  id: string; tune: Tune; port: Port; origin: number;
  /** 何周目かと、次に予約する音の番号。 */
  loop: number; next: number;
  ramp: { from: number; to: number; start: number; end: number };
}

/** 音を1つ予約して、鳴らす部品を返す。鳴り終えたら自分でつながりを外す。 */
export function playNote(context: BaseAudioContext, out: AudioNode,
  { wave, volume, attack, sustain, release, glide, seconds, hertz }: Omit<TuneNote, "part" | "at">, start: number) {
  const node = context.createOscillator();
  node.type = wave;
  if (glide) {
    node.frequency.setValueAtTime(hertz * glide, start);
    node.frequency.exponentialRampToValueAtTime(hertz, start + Math.min(0.06, seconds));
  } else node.frequency.setValueAtTime(hertz, start);
  const end = start + seconds;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + Math.min(attack, seconds * 0.3));
  gain.gain.exponentialRampToValueAtTime(volume * sustain, end - Math.min(release, seconds * 0.3));
  gain.gain.linearRampToValueAtTime(0, end);
  node.connect(gain).connect(out);
  node.addEventListener("ended", () => {
    node.disconnect();
    gain.disconnect();
  });
  node.start(start);
  node.stop(end);
  return node;
}

/**
 * tunes は名前ごとの { song, notes, seconds, bar }。song が同じ曲（昼と夜）は、同じ小節の続きから鳴らす。
 * audio は createAudio の返す物。
 */
export function createLoopPlayer(audio: Outlet, tunes: Record<string, Tune>) {
  // song ごとの、次に鳴らし始める小節。始めに戻り続けないために覚えておく
  const resume = new Map<string, number>();
  let voices: Voice[] = [];
  let current: string | null = null;

  const levelAt = ({ ramp: { from, to, start, end } }: Voice, time: number) =>
    (time >= end ? to : from + (to - from) * Math.max(0, (time - start) / (end - start)));

  function fade(voice: Voice, to: number, seconds: number, now: number) {
    const from = levelAt(voice, now);
    voice.ramp = { from, to, start: now, end: now + seconds };
    const { gain } = voice.port.out;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(from, now);
    gain.linearRampToValueAtTime(to, now + seconds);
  }

  const barOf = ({ tune, origin }: Voice, now: number) =>
    Math.ceil((now - origin) / tune.bar - 1e-6) % Math.round(tune.seconds / tune.bar);

  function remove(voice: Voice, now: number) {
    resume.set(voice.tune.song, barOf(voice, now));
    voice.port.out.disconnect();
    voices = voices.filter((other) => other !== voice);
  }

  function add(id: string, now: number) {
    const tune = tunes[id];
    const port = tune && audio.open();
    if (!port) return false;
    const same = voices.find((voice) => voice.tune.song === tune.song);
    const bar = same ? barOf(same, now) : resume.get(tune.song) ?? 0;
    port.out.gain.value = 0;
    voices.push({ id, tune, port, origin: now - bar * tune.bar, loop: 0, next: 0, ramp: { from: 0, to: 0, start: now, end: now } });
    return true;
  }

  function switchTo(id: string | null, seconds: number, now: number) {
    // 重ねるのは、入る曲と消える曲の2つまで
    for (const voice of [...voices]) if (voice.id !== id && voice.id !== current) remove(voice, now);
    if (id && !voices.some((voice) => voice.id === id) && !add(id, now)) return;
    current = id;
    for (const voice of voices) fade(voice, voice.id === id ? 1 : 0, seconds, now);
  }

  function schedule(voice: Voice, now: number, player: { played: number; live: number; loudest: number }) {
    const { tune: { notes, seconds }, port: { context, out }, ramp } = voice;
    for (;;) {
      const note = notes[voice.next];
      const at = voice.origin + voice.loop * seconds + note.at;
      if (at >= now + AHEAD) return;
      // 過ぎた音をまとめて鳴らすと濁った大きな音になる。消えきったあとの音は作らない
      if (at >= now - 0.05 && (ramp.to > 0 || at < ramp.end)) {
        const node = playNote(context, out, note, Math.max(at, context.currentTime));
        player.played++;
        player.live++;
        node.addEventListener("ended", () => player.live--);
        player.loudest = Math.max(player.loudest, note.volume);
      }
      voice.next = (voice.next + 1) % notes.length;
      if (!voice.next) voice.loop++;
    }
  }

  return {
    /** 予約した音の数、まだつながっている音の数、いちばん大きい音量。画面なしの確認は、耳の代わりにこれを読む。 */
    played: 0,
    live: 0,
    loudest: 0,
    get current() { return current; },
    /** 鳴っている曲と、その音量の割合。 */
    get voices() {
      const now = audio.time;
      return voices.map((voice) => ({ id: voice.id, level: levelAt(voice, now ?? voice.ramp.end), bar: barOf(voice, now ?? voice.origin) }));
    },
    /** 毎コマ呼ぶ。id の曲でなければ seconds をかけて入れ替える。null は止める。 */
    step(id: string | null, seconds: number) {
      const now = audio.time;
      if (now === null) return;
      if (id !== current) switchTo(id, seconds, now);
      for (const voice of [...voices]) {
        if (voice.ramp.to === 0 && now >= voice.ramp.end) remove(voice, now);
        else schedule(voice, now, this);
      }
    },
  };
}
