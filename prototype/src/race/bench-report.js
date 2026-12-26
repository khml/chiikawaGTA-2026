import { androidDetails, reportText } from "./bench.ts";

/** 配布先のHTTPではClipboard APIを使えない。自動コピーができなくても全文を選択したままにする。 */
async function copy(box) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(box.value);
      return true;
    }
  } catch {
    // 許可されない場合も選択範囲からコピーできることがある
  }
  box.hidden = false;
  box.focus();
  box.select();
  box.setSelectionRange(0, box.value.length);
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  }
}

export function showReport(title, samples, info = null) {
  const report = document.getElementById("bench");
  const table = report.querySelector("tbody");
  const box = report.querySelector("textarea");
  const button = report.querySelector("button");
  const status = report.querySelector('[role="status"]');
  report.querySelector("strong").textContent = info ? `ゲームの読み込み ${title}秒（参考）` : `表題まで ${title}秒`;
  if (info) {
    const details = document.getElementById("android-details");
    details.textContent = androidDetails(info);
    details.hidden = false;
  }
  for (const { name, mean, slow } of samples) {
    const row = table.insertRow();
    row.insertCell().textContent = name;
    row.insertCell().textContent = mean;
    row.insertCell().textContent = slow;
  }
  box.value = reportText(title, samples, info);
  button.addEventListener("click", async () => {
    const copied = await copy(box);
    box.hidden = copied;
    if (copied) button.focus();
    status.textContent = copied ? "コピーしました。そのまま貼り付けられます" : "下の欄を長押しして「コピー」を選んでください";
  });
  report.hidden = false;
  button.focus();
}
