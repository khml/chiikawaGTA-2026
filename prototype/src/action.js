/**
 * 行動ボタンの相手が重なったときに、いちばん近いものを選ぶ。
 * options は { gap, ... } で、相手がいないものは空でよい。同じ近さなら先に書いた方。
 */
export const nearest = (...options) => options.filter(Boolean).sort((a, b) => a.gap - b.gap)[0];
