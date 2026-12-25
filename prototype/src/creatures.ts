// 図鑑に残る生き物の一覧と、いま出会えるものの決まり。描画は扱わない。
// 天気や季節の条件を足すときは、種類に欄を足して availableAt で調べる。欄の無い種類は、いつでも出会える。

import { TIDE_CREATURES, TIDE_KIND, TIDE_PLACE } from "./areas/beach/tidepool.ts";

type Kind = "fish" | "bug" | "shell" | "tide";
type Time = "day" | "night" | "any";
/** 図鑑の絵と町の形で共通の、形の名前と2色。 */
export interface Look { shape: string; main: string; sub: string }
export interface Creature { id: string; kind: Kind; name: string; place: string; time: Time; hint: string; look: Look }
type Entry = [name: string, place: string, time: Time, hint: string, shape: string, main: string, sub: string];

export const KINDS: Record<Kind, string> = { fish: "さかな", bug: "むし", shell: "かい", ...TIDE_KIND };

export const PLACES: Record<string, string> = {
  pond: "草原の池",
  sea: "海辺の岸",
  pier: "海辺の桟橋",
  meadow: "草原の草木",
  field: "野原の草木",
  forest: "森の草木",
  sand: "貝ひろい",
  dive: "貝もぐり",
  tarn: "山の池",
  mountain: "山の林",
  river: "川",
  riverside: "水車の里の水辺",
  ...TIDE_PLACE,
};

export const TIMES: Record<Time, string> = { day: "ひる", night: "よる", any: "いつでも" };

const creature = (id: string, kind: Kind, ...[name, place, time, hint, shape, main, sub]: Entry): Creature =>
  ({ id, kind, name, place, time, hint, look: { shape, main, sub } });
const fish = (id: string, ...rest: Entry) => creature(id, "fish", ...rest);
const bug = (id: string, ...rest: Entry) => creature(id, "bug", ...rest);
const shell = (id: string, ...rest: Entry) => creature(id, "shell", ...rest);

export const CREATURES: Creature[] = [
  fish("funa", "ころころブナ", "pond", "any", "まるいおなかで、のんびり泳ぐ", "round", "#c9a25e", "#f2dca0"),
  fish("medaka", "しましまメダカ", "pond", "day", "明るい水面に集まる", "slim", "#f2b84b", "#7a5436"),
  fish("koi", "ももいろゴイ", "pond", "day", "ひなたが好き", "round", "#f59fb4", "#fff1f3"),
  fish("namazu", "ひげまるナマズ", "pond", "night", "暗くなると底から出てくる", "whisker", "#6f7f8f", "#cdd6dc"),
  fish("tsukimi", "つきみウオ", "pond", "night", "月のうつる水が好き", "round", "#f6e27a", "#8fa8dc"),
  fish("aji", "そらいろアジ", "sea", "day", "青い浅瀬を群れで泳ぐ", "slim", "#69b7e0", "#e4f4fb"),
  fish("fugu", "ぷくぷくフグ", "sea", "any", "びっくりすると、ふくらむ", "puffer", "#f0c94f", "#fff8dc"),
  fish("shimadai", "しまもようダイ", "sea", "day", "白と赤のしまが目じるし", "round", "#e8705f", "#fff1e8"),
  fish("ika", "よるいろイカ", "sea", "night", "夜の海をすいすい進む", "squid", "#a58fd6", "#efe8ff"),
  fish("sayori", "ほそながサヨリ", "pier", "day", "桟橋の下を細く泳ぐ", "slim", "#8fd0c0", "#2f8f86"),
  fish("karei", "ぺたんこカレイ", "pier", "any", "深い所で横になっている", "flat", "#b98f6a", "#ead3b4"),
  fish("tatsunoko", "ほしのタツノコ", "pier", "night", "桟橋の先で、ゆらゆら", "horse", "#f29ac0", "#ffe27a"),

  fish("kumomasu", "くもうつしマス", "tarn", "day", "水にうつる雲を追いかける", "slim", "#a9c8e8", "#6f8fb8"),
  fish("iwadojo", "いわかげドジョウ", "tarn", "any", "石のかげで、ひと休み", "whisker", "#b59a78", "#efe0c4"),
  fish("wakakusa", "わかくさハヤ", "tarn", "day", "浅い所をすばやく泳ぐ", "slim", "#9ccc7a", "#eef7d8"),
  fish("hoshimasu", "ほしくずマス", "tarn", "night", "背中の点が星のよう", "round", "#5f6fb0", "#ffe27a"),
  fish("yukidama", "ゆきだまウオ", "tarn", "night", "冷たい水でまんまる", "puffer", "#dbeef7", "#8fb8d8"),

  fish("ayu", "すいすいアユ", "river", "day", "石のこけを食べて、速く泳ぐ", "slim", "#b7c98a", "#f4d35e"),
  fish("oikawa", "にじいろオイカワ", "river", "day", "浅い瀬で、おなかが光る", "slim", "#7fc8c2", "#f49ac1"),
  fish("ugui", "はやおよぎウグイ", "river", "any", "流れの中を、群れで進む", "round", "#a9b7a0", "#e98a62"),
  fish("unagi", "にょろりウナギ", "river", "night", "暗くなると、石の間から出る", "whisker", "#5e6b63", "#d8cfa8"),
  fish("gigi", "ぎぎなきギギ", "river", "night", "ぎぎと鳴くひげの魚", "whisker", "#b08a4a", "#5d4a36"),

  bug("shirochou", "しろまるチョウ", "meadow", "day", "花の近くをひらひら", "butterfly", "#fffaf0", "#f6c445"),
  bug("tentou", "みずたまテントウ", "meadow", "day", "茂みの葉っぱがお気に入り", "ladybug", "#e8584c", "#4b3426"),
  bug("watage", "わたげバッタ", "meadow", "any", "ふわふわの首まきをしている", "hopper", "#b9d77a", "#ffffff"),
  bug("hotaru", "あかりホタル", "meadow", "night", "おしりがぽっと光る", "firefly", "#7a6a9a", "#f9f36b"),
  bug("kusabatta", "くさいろバッタ", "field", "day", "草と同じ色でかくれる", "hopper", "#7fb558", "#4f8a3c"),
  bug("tonbo", "ゆうやけトンボ", "field", "day", "風にのって止まる", "dragonfly", "#ef7a4a", "#dff1fb"),
  bug("koorogi", "すずなりコオロギ", "field", "night", "りんりんと鳴く", "hopper", "#8a6a4f", "#f2c14e"),
  bug("konayuki", "こなゆきガ", "field", "night", "白い粉の羽でふわり", "butterfly", "#d9e4f5", "#a9b8dc"),
  bug("komorebi", "こもれびチョウ", "forest", "day", "木の間の光をおいかける", "butterfly", "#9fdcb4", "#f6e27a"),
  bug("kogane", "ころころコガネ", "forest", "day", "ぴかぴかの丸い背中", "ladybug", "#58b59a", "#e8c24f"),
  bug("donguri", "どんぐりカブト", "forest", "night", "どんぐり色のつのが1本", "beetle", "#a8673a", "#6b4527"),
  bug("hasami", "はさみクワガタ", "forest", "night", "2本のはさみをかかげる", "stag", "#5d5470", "#c3aee6"),

  bug("minechou", "みねぞらチョウ", "mountain", "day", "峰の風に乗ってくる", "butterfly", "#8fb4f0", "#fffaf0"),
  bug("kokedama", "こけだまテントウ", "mountain", "day", "こけの色の丸い背中", "ladybug", "#8fae4e", "#4b5a2a"),
  bug("iwatobi", "いわとびバッタ", "mountain", "any", "石から石へぴょん", "hopper", "#a7a296", "#e2604f"),
  bug("ginkuwa", "ぎんいろクワガタ", "mountain", "night", "月あかりで銀に光る", "stag", "#aab6c8", "#6f7f9a"),
  bug("yotsuyu", "よつゆホタル", "mountain", "night", "青い灯りをともす", "firefly", "#4f7f86", "#9ff0e8"),

  bug("haguro", "ハグロトンボ", "riverside", "day", "黒い羽を、ひらひら閉じる", "dragonfly", "#3f8f7a", "#4a4a55"),
  bug("oniyanma", "オニヤンマ", "riverside", "day", "水路の上を、行ったり来たり", "dragonfly", "#4b4030", "#f2d648"),
  bug("kawarabatta", "カワラバッタ", "riverside", "day", "石の色にそっくり", "hopper", "#b9b2a4", "#7fb3d5"),
  bug("genji", "ゲンジボタル", "riverside", "night", "水の上で、ゆっくり光る", "firefly", "#5a4a52", "#dff56a"),
  bug("kantan", "カンタン", "riverside", "night", "草のかげで、るるると鳴く", "hopper", "#cfe3a0", "#9ab56a"),

  shell("sakura", "さくらがい", "sand", "any", "うすい桃色のかけら", "clam", "#f8b7c4", "#ffe4ea"),
  shell("ougi", "おうぎがい", "sand", "any", "扇のようなすじがある", "fan", "#f4a261", "#ffe3bd"),
  shell("makimaki", "まきまきがい", "sand", "any", "くるくると巻いている", "spiral", "#d9b98a", "#8a6a4f"),
  shell("niji", "にじいろがい", "dive", "any", "水の中で色が変わる", "fan", "#8fd0e8", "#d7a8f0"),
  shell("shinju", "しんじゅがい", "dive", "any", "まるい粒を抱いている", "pearl", "#c3aee6", "#ffffff"),
  shell("uzumaki", "うずしおがい", "dive", "any", "耳に当てると波の音", "spiral", "#6fc6b8", "#fff4d6"),

  ...TIDE_CREATURES,
];

export const creatureOf = (id: string) => CREATURES.find((c) => c.id === id);

/** night は夜の深さ（0〜1）。 */
export const timeOf = (night: number) => (night < 0.5 ? "day" : "night");

export const availableAt = (place: string, night: number) =>
  CREATURES.filter((c) => c.place === place && (c.time === "any" || c.time === timeOf(night)));

// まだ見つけていない物が出やすいほど、同じ物ばかりで待たされずに図鑑がうまる
const NEW_WEIGHT = 3;

/** その場所と時間の1つを選ぶ。found は見つけた id の集まり。何もいなければ null。 */
export function pickCreature(place: string, night: number, found: Set<string>, random = Math.random): Creature | null {
  const list = availableAt(place, night);
  const weights = list.map(({ id }) => (found.has(id) ? 1 : NEW_WEIGHT));
  let roll = random() * weights.reduce((sum, w) => sum + w, 0);
  return list.find((_, i) => (roll -= weights[i]) < 0) ?? list.at(-1) ?? null;
}
