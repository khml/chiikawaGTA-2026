// 町の曲。どの曲を流すかは town-choice.ts、鳴らし方は loop-music.ts が決める。
import { openDrawer } from "../drawer.ts";
import { createLoopPlayer, playNote } from "../loop-music.ts";
import { createChooser } from "../town-choice.ts";
import { TUNES } from "../town-tunes.ts";

/** 秒。CHANGE はエリアと昼夜の入れ替え、CUT は場面に入るときと消すとき。 */
const CHANGE = 2.5;
const CUT = 0.3;
const RENDER_RATE = 22050;

export function create(town) {
  const drawer = openDrawer(town.storage, "bgm");
  let on = drawer.read()?.off !== true;
  const choose = createChooser();
  const player = createLoopPlayer(town.audio, TUNES);

  const label = () => (on ? "曲を消す" : "曲を鳴らす");
  function toggle() {
    on = !on;
    drawer.write({ off: !on });
    item.textContent = label();
    town.say(on ? "曲を鳴らすよ" : "曲を消したよ");
  }
  const item = town.addMenu(label(), toggle);
  town.addKey("KeyK", toggle);

  return {
    id: "bgm",
    player,
    get on() { return on; },
    step(dt, { indoors }) {
      const play = town.board.play;
      const id = choose(dt, {
        area: town.here.id, night: town.night, indoors, concert: town.concert || Boolean(town.features.get("stories")?.celebrating),
        chimera: Boolean(play?.foes?.some(({ look }) => look === "chimera")), scare: Boolean(play?.guards),
      });
      // 「音を消す」の間は、聞こえない音を作らない
      // 回転木馬の曲と重ならないようにする
      const heard = on && town.audio.on && !town.features.get("carousel")?.sounding;
      player.step(heard ? id : null, heard && id ? CHANGE : CUT);
    },
    /** 1周を書き出して、振幅の最大を返す。画面なしの確認で、音割れがないかを調べる。 */
    async render(name: keyof typeof TUNES) {
      const { notes, seconds } = TUNES[name];
      const context = new OfflineAudioContext(1, Math.ceil(seconds * RENDER_RATE), RENDER_RATE);
      for (const note of notes) playNote(context, context.destination, note, note.at);
      const samples = (await context.startRendering()).getChannelData(0);
      return samples.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0);
    },
  };
}
