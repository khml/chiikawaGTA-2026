// 姿ごとの専用のあいさつとせりふ。無い姿の住人は、いるエリアのせりふを話す。
/** 住人の声。ask から後ろは、依頼や食事の場面がある子だけが持つ。 */
export interface Voice {
  greeting: string; lines: string[]; night?: string;
  name?: string; ask?: string; thanks?: string; eat?: string; full?: string;
}

export const ARMOR_VOICE: Voice = {
  greeting: "ガシャッと、どうも",
  lines: [
    "兜の若葉、育ってるんだ", "歩くとガシャガシャ鳴るの", "マント、お気に入りなんだ",
    "中は意外とすずしいよ", "日なたでは熱くなるんだ",
  ],
};

/** 居場所のある4人の声。night は夜にだけ話し、ask と thanks は依頼の始めと終わりに話す。 */
export const RESIDENT_VOICES: Record<string, Voice> = {
  cook: {
    name: "料理番", ask: "熱いうちにね！", thanks: "さすが、早いね！",
    eat: "熱いうちにどうぞ！", full: "いい食べっぷり！",
    greeting: "いらっしゃい！",
    lines: ["今日のだしは自信作", "ねぎは多めにする？", "寸胴の番はまかせて", "味見は三回までだよ", "湯気の向こうで失礼"],
    night: "夜食に一杯どう？",
  },
  gourmet: {
    name: "食いしん坊", ask: "おなかぺこぺこ…", thanks: "ああ、しあわせ！",
    eat: "みんなで食べよう", full: "また持ち寄ろうね",
    greeting: "もぐ…こんにちは",
    lines: ["切り株が食卓なんだ", "湯のみは温めてあるよ", "次は何を食べようかな", "お皿が空くとさみしい", "においで道がわかるよ"],
    night: "寝る前のひと口は別",
  },
  bookseller: {
    name: "本屋", ask: "本が迷子なんだ", thanks: "みんな帰ってきた！",
    greeting: "どうぞ見ていって",
    lines: ["古い本はいい匂い", "しおりは葉っぱなんだ", "読みかけが山ほど…", "雨の日は店じまい", "図鑑がよく売れるよ"],
    night: "続きは灯りの下でね",
  },
  explorer: {
    name: "探検家", ask: "旗を見てきてよ", thanks: "君も探検家だね！",
    greeting: "やあ、旅の方！",
    lines: ["地図のここが怪しい", "旗を立てたら一休み", "風車は道しるべだよ", "知らない丘があるはず", "靴ひもはしっかりね"],
    night: "星を見れば北がわかる",
  },
  innkeeper: {
    name: "宿の主人", ask: "干した物が、山の上まで飛んじゃった…", thanks: "今夜もぐっすり眠れるよ！",
    greeting: "ようこそ、ふもとへ",
    lines: ["まくらは日なたに干すの", "朝市のお弁当、おすすめだよ", "坂の前にひと休みどうぞ", "窓から頂上が見えるんだ"],
    night: "灯りはつけておくね",
  },
  bellkeeper: {
    name: "鐘守り", ask: "山の便りを、頼めるかな", thanks: "返事の鐘を鳴らしておくね！",
    greeting: "てっぺんへようこそ",
    lines: ["晴れた日は町まで見えるよ", "鐘は一日三回がちょうどいい", "風鈴の音で風向きがわかる", "望遠鏡は南向きだよ"],
    night: "町の灯り、数えてみる？",
  },
  hutkeeper: {
    name: "番人", ask: "山小屋の手伝いを、頼めるかな", thanks: "助かったよ！",
    greeting: "山小屋へ、ようこそ",
    lines: ["やかんはいつも温めてあるよ", "羊は日なたが大好き", "北の池に、魚がいるんだ", "まきは乾いたのがいちばん"],
    night: "毛布、もう一枚いる？",
  },
  grower: {
    name: "花育て", ask: "花の世話を、手伝ってくれる？", thanks: "花もよろこんでるよ！",
    greeting: "いい香りでしょう",
    lines: ["水やりは朝がすき", "つぼみに名前をつけてるの", "東の林は虫がにぎやか", "風で種が遠くへ行くんだ"],
    night: "星の下の花も、すてきだよ",
  },
  miller: {
    name: "粉ひき", ask: "粉の仕事を、手伝ってくれる？", thanks: "おかげで、いい粉になるよ！",
    greeting: "ようこそ、水車へ",
    lines: ["石うすは、ゆっくりがいい", "ひきたては香りがちがう", "水車は一日じゅう働くよ", "前かけが、まっ白でしょ"],
    night: "水の音は、子守歌だね",
  },
  shipwright: {
    name: "舟大工", ask: "川のことで、頼めるかな", thanks: "さすがだ、いい腕だね！",
    greeting: "舟のことなら、まかせて",
    lines: ["木の香りがすきなんだ", "板は、よく乾かすんだ", "流れを読むのがこつさ", "橋の下は、ゆっくりね"],
    night: "灯りがあれば、安心だ",
  },
  farmer: {
    name: "畑の手伝い", ask: "畑の仕事を、手伝ってくれる？", thanks: "いっしょだと、はかどるね！",
    greeting: "畑へようこそ",
    lines: ["花はやさしく摘んでね", "茶葉は、若い芽がいいんだ", "摘んでも、またのびるよ", "粉屋の石がま、もう使った？"],
    night: "お茶をのんで、あったまろう",
  },
};

const WEATHER_REMARKS: Record<string, string> = {
  sunny: "おひさま、ぽかぽか", cloudy: "雲が出てきたね", rain: "雨の音、いいね", snow: "雪だよ、ふわふわ",
};
const SEASON_REMARKS: Record<string, string> = {
  spring: "お花がきれいだね", summer: "日ざしがまぶしい", autumn: "葉っぱが色づいた", winter: "灯りがきれいだね",
};
// 本屋は「雨の日は店じまい」と話すので、雨をよろこぶ言葉にしない
const OWN_REMARKS: Record<string, Record<string, string>> = { bookseller: { rain: "今日は早じまいかな" } };

/** 住人がはさむ、天気と季節の一言。 */
export const remarksFor = (who: string, { weather, season }: { weather: string; season: string }) =>
  [OWN_REMARKS[who]?.[weather] ?? WEATHER_REMARKS[weather], SEASON_REMARKS[season]];

/** 時間切れのあと、もう一度受ける方法。住人の依頼は、開始の光に入っても始まらない。 */
export const retryHint = (from: string) => (RESIDENT_VOICES[from]
  ? `${RESIDENT_VOICES[from].name}に話しかけて受け直してね` : "黄色い光に入り直すと再挑戦できるよ");
