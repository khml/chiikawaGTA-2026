// 曲を、音の時計に合わせて鳴らす。譜面は呼ぶ側が渡す。

type Part = "melody" | "bass" | "chord" | "click";
/** 譜面の音1つ。at は曲の始めからの秒数、hertz は高さ。 */
export interface Note { at: number; part: Part; seconds: number; hertz: number }
/** 音の出口。audio.ts の createAudio が返す物の一部。 */
interface Port { context: AudioContext; out: AudioNode }

// 描画の遅いコマを挟んでも途切れないだけ、先の音まで予約する
const AHEAD = 1;
const PARTS: Record<Part, { wave: OscillatorType; volume: number }> = {
  melody: { wave: "triangle", volume: 0.2 },
  bass: { wave: "sine", volume: 0.18 },
  chord: { wave: "triangle", volume: 0.04 },
  click: { wave: "square", volume: 0.05 },
};

/** notes は時刻の順。audio は createAudio の返す物。 */
export function createMusic(audio: { open(): Port | null }, notes: Note[]) {
  let next = 0;
  let port: Port | null = null;

  function tone({ part, seconds, hertz }: Note, start: number) {
    const { context, out } = port;
    const { wave, volume } = PARTS[part];
    const node = context.createOscillator();
    node.type = wave;
    node.frequency.setValueAtTime(hertz, start);
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    node.connect(gain).connect(out);
    node.start(start);
    node.stop(start + seconds);
  }

  return {
    /** 予約した音の数。画面なしの確認では耳で確かめられないので、数えられるようにする。 */
    played: 0,
    /** time はいまの曲の時刻。毎コマ呼ぶ。 */
    schedule(time: number) {
      port ??= audio.open();
      if (!port) return;
      const { context } = port;
      // スピーカーから出るまでの遅れの分だけ早く鳴らし、耳に届く時刻を印に合わせる
      const late = context.outputLatency || context.baseLatency || 0;
      for (; next < notes.length && notes[next].at < time + AHEAD; next++) {
        const left = notes[next].at - time;
        // 過ぎた音をまとめて鳴らすと、濁った大きな音になる
        if (left < -0.05) continue;
        tone(notes[next], context.currentTime + Math.max(0, left - late));
        this.played++;
      }
    },
    stop() {
      port?.out.disconnect();
      next = notes.length;
    },
  };
}
