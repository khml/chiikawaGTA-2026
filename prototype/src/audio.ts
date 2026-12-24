// 音をその場で作って鳴らす。録音した音のファイルは、共有用のファイルが大きくなるので使わない。
import { SOUNDS, type SoundNote } from "./sounds.ts";

interface Parts { Context?: typeof AudioContext; storage?: Pick<Storage, "getItem" | "setItem"> | null; isHidden?: () => boolean }

const SAVE_KEY = "chiikawa-town-sound";
const LOG_LIMIT = 300;
const ENGINE_VOLUME = 0.05;
const ENGINE_IDLE = 48;
const ENGINE_RANGE = 80;
const RAIN_VOLUME = 0.045;
// 短いと、同じ雨音のくり返しに聞こえる
const RAIN_LOOP_SECONDS = 2;
const RIVER_VOLUME = 0.09;
const RIVER_LOOP_SECONDS = 3;

function openSaved(storage: Parts["storage"]) {
  try {
    return storage?.getItem(SAVE_KEY) !== "off";
  } catch {
    return true;
  }
}

/** Context は音の機能。ない機器では undefined を渡すと、何も鳴らさずに動く。 */
export function createAudio({ Context, storage, isHidden = () => false }: Parts) {
  let on = openSaved(storage);
  let context: AudioContext | undefined;
  let master: GainNode | undefined;
  let noise: AudioBuffer;
  let engine: { tone: OscillatorNode; gain: GainNode } | undefined;
  let shower: { gain: GainNode } | undefined;
  let stream: { gain: GainNode } | undefined;
  let broken = !Context;
  // 画面なしの確認では耳で確かめられないので、鳴らした音だけを残す
  const log: { name: string; volume: number; pan: number }[] = [];

  /** 音の不具合で、ゲームまで止めない。 */
  const safely = <T>(action: () => T): T | undefined => {
    if (broken) return undefined;
    try {
      return action();
    } catch {
      broken = true;
      return undefined;
    }
  };

  function build() {
    context = new Context();
    // 重なった音が割れるのを防ぐ
    const limiter = context.createDynamicsCompressor();
    limiter.connect(context.destination);
    master = context.createGain();
    // 消したまま開いた画面でも、曲が鳴らないようにする
    master.gain.value = on ? 1 : 0;
    master.connect(limiter);
    noise = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }

  const audible = () => !broken && on && !isHidden() && context?.state === "running";

  /** 1音の出どころ。雑音は、高さの代わりに、通す音の帯を動かす。 */
  function voice(wave: SoundNote["wave"]) {
    if (wave !== "noise") {
      const node = context.createOscillator();
      node.type = wave;
      return { node, out: node };
    }
    const node = context.createBufferSource();
    node.buffer = noise;
    node.loop = true;
    const out = context.createBiquadFilter();
    out.type = "bandpass";
    node.connect(out);
    return { node, out };
  }

  function source({ wave, from, to }: SoundNote, start: number, end: number): AudioNode {
    const { node, out } = voice(wave);
    out.frequency.setValueAtTime(from, start);
    out.frequency.exponentialRampToValueAtTime(to, end);
    node.start(start);
    node.stop(end);
    return out;
  }

  /** 走り続ける音なので、作り直さずに高さと大きさだけを変える。 */
  function buildEngine() {
    const tone = context.createOscillator();
    tone.type = "sawtooth";
    const soft = context.createBiquadFilter();
    soft.type = "lowpass";
    soft.frequency.value = 320;
    const gain = context.createGain();
    gain.gain.value = 0;
    tone.connect(soft).connect(gain).connect(master);
    tone.start();
    return { tone, gain };
  }

  /** 雨や川の音は鳴り続けるので、作り直さずに大きさだけを変える。swell は、時刻ごとの強弱。 */
  function buildBed(seconds: number, cutoff: number, swell = (_t: number) => 1) {
    const loop = context.createBufferSource();
    loop.buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
    const samples = loop.buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * swell(i / context.sampleRate);
    loop.loop = true;
    const soft = context.createBiquadFilter();
    soft.type = "lowpass";
    soft.frequency.value = cutoff;
    const gain = context.createGain();
    gain.gain.value = 0;
    loop.connect(soft).connect(gain).connect(master);
    loop.start();
    return { gain };
  }

  // 雨と聞き分けられるよう、こもった音に、こぽこぽという強弱を付ける。くり返しの継ぎ目が出ない速さにする
  const bubble = (t: number) => 0.55 + 0.25 * Math.sin((t * Math.PI * 2 * 7) / RIVER_LOOP_SECONDS)
    + 0.2 * Math.sin((t * Math.PI * 2 * 17) / RIVER_LOOP_SECONDS);

  return {
    log,
    get on() { return on; },
    get state() { return broken ? "none" : context?.state ?? "waiting"; },
    /** 音の時計の秒。動いていないときは null。 */
    get time() { return !broken && context?.state === "running" ? context.currentTime : null; },

    /** 曲を流す口 { context, out }。鳴らせないときは null。消音は、この先の master で効く。 */
    open() {
      if (broken || context?.state !== "running") return null;
      return safely(() => {
        const out = context.createGain();
        out.connect(master);
        return { context, out };
      }) ?? null;
    },

    /** 触れるかキーを押すまで鳴らせない決まりなので、そのたびに呼ぶ。 */
    start() {
      safely(() => {
        if (!context) build();
        if (context.state !== "running" && !isHidden()) context.resume()?.catch?.(() => {});
      });
    },

    /** ページが隠れたら止め、戻ったら続ける。 */
    showHidden() {
      safely(() => {
        if (!context) return;
        (isHidden() ? context.suspend() : context.resume())?.catch?.(() => {});
      });
    },

    play(name: string, { volume = 1, pan = 0 } = {}) {
      if (!audible()) return;
      safely(() => {
        const sound = SOUNDS[name];
        const place = context.createStereoPanner?.() ?? context.createGain();
        if ("pan" in place) place.pan.value = pan;
        place.connect(master);
        for (const note of sound.notes) {
          const start = context.currentTime + (note.at ?? 0);
          const end = start + note.seconds;
          const gain = context.createGain();
          gain.gain.setValueAtTime(sound.volume * volume, start);
          gain.gain.exponentialRampToValueAtTime(0.0001, end);
          source(note, start, end).connect(gain).connect(place);
        }
        log.push({ name, volume, pan });
        if (log.length > LOG_LIMIT) log.shift();
      });
    },

    /** speed は最高速度に対する割合。乗っていないときは null。rough は傷んだ車のがたつき。 */
    engine(speed: number | null, rough = false) {
      if (!context || (speed === null && !engine)) return;
      safely(() => {
        engine ??= buildEngine();
        // 傷んだ車は、大きさを細かく落としてがたつかせる
        const stutter = rough && Math.floor(context.currentTime * 11) % 2 ? 0.45 : 1;
        const level = speed === null || !audible() ? 0 : ENGINE_VOLUME * stutter;
        this.engineRough = rough;
        engine.gain.gain.setTargetAtTime(level, context.currentTime, 0.05);
        if (speed !== null) engine.tone.frequency.setTargetAtTime(ENGINE_IDLE + ENGINE_RANGE * speed, context.currentTime, 0.08);
        this.engineLevel = level;
        this.enginePitch = speed;
      });
    },

    /** amount は降り方（0〜1）。 */
    rain(amount: number) {
      if (!context || (!amount && !shower)) return;
      safely(() => {
        shower ??= buildBed(RAIN_LOOP_SECONDS, 2400);
        const level = audible() ? RAIN_VOLUME * amount : 0;
        shower.gain.gain.setTargetAtTime(level, context.currentTime, 0.2);
        this.rainLevel = level;
      });
    },

    /** amount は川の近さ（0〜1）。 */
    river(amount: number) {
      if (!context || (!amount && !stream)) return;
      safely(() => {
        stream ??= buildBed(RIVER_LOOP_SECONDS, 900, bubble);
        const level = audible() ? RIVER_VOLUME * amount : 0;
        stream.gain.gain.setTargetAtTime(level, context.currentTime, 0.2);
        this.riverLevel = level;
      });
    },

    toggle() {
      on = !on;
      try {
        storage?.setItem(SAVE_KEY, on ? "on" : "off");
      } catch {
        // 残せなくても、開いている間は選んだとおりにする
      }
      safely(() => master && master.gain.setTargetAtTime(on ? 1 : 0, context.currentTime, 0.01));
      return on;
    },
  };
}

// 押している間だけ効く運転や視点のボタンと、跳ぶ音があるジャンプは除く
const TAPPABLE = "button:not(:disabled):not(#buttons button):not(#turn-left):not(#turn-right)";
const CLICK_AFTER_TOUCH_MS = 700;

/** ボタンを押した瞬間に1回だけ知らせる。タッチのあとに届く click は数えない。 */
export function listenButtons(onTap: () => void) {
  let touchedAt = -Infinity;
  const inShop = (event: Event) => (event.target as Element).closest?.("#shop");
  // お店の一覧は指でなぞって動かすので、触れただけでは鳴らさない
  addEventListener("touchstart", (event) => {
    if (!(event.target as Element).closest?.(TAPPABLE) || inShop(event)) return;
    touchedAt = event.timeStamp;
    onTap();
  }, { capture: true, passive: true });
  addEventListener("click", (event) => {
    if ((event.target as Element).closest?.(TAPPABLE) && (inShop(event) || event.timeStamp - touchedAt >= CLICK_AFTER_TOUCH_MS)) onTap();
  }, true);
}
