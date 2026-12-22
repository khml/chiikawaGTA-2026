// ==UserScript==
// @name         Google画像検索 クリックダウンロード
// @namespace    click-download
// @version      1.0
// @description  右下のボタンをONにすると、クリックした画像を保存する
// @match        https://www.google.com/search*
// @match        https://www.google.co.jp/search*
// @grant        GM_xmlhttpRequest
// @grant        GM_openInTab
// @connect      *
// @noframes
// ==/UserScript==

(() => {
  const params = new URLSearchParams(location.search);
  if (params.get("udm") !== "2" && params.get("tbm") !== "isch") return;

  const WAIT_MS = 2500;
  const MIN_SIZE = 50;
  const onGoogle = /(^|\.)google\./.test(location.hostname);
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const toast = document.createElement("div");
  toast.style.cssText =
    "position:fixed;left:16px;bottom:16px;z-index:2147483647;padding:10px 14px;" +
    "background:#222;color:#fff;font:14px sans-serif;border-radius:6px;pointer-events:none;display:none";
  document.body.append(toast);
  let toastTimer;
  const notify = (text) => {
    toast.textContent = text;
    toast.style.display = "block";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast.style.display = "none"), 4000);
  };

  // Googleは画像の上に透明な要素を重ねるため、event.targetだけでは画像を特定できない
  const findImage = (event) => {
    const img = document
      .elementsFromPoint(event.clientX, event.clientY)
      .find((el) => el.tagName === "IMG" && el.width >= MIN_SIZE && el.height >= MIN_SIZE);
    const control = event.target.closest("button,input,textarea,select,[role=button]");
    return img && (!control || control.contains(img)) ? img : null;
  };

  const isThumbnail = (url) =>
    onGoogle && (/^data:/.test(url) || /(^|\.)gstatic\.com$/.test(new URL(url).hostname));

  const originalUrl = (img) => {
    const href = img.closest("a")?.href;
    if (onGoogle && href && URL.canParse(href)) {
      const fromLink = new URL(href).searchParams.get("imgurl");
      if (fromLink) return fromLink;
    }
    const src = img.currentSrc || img.src;
    return src && !isThumbnail(src) ? src : null;
  };

  // 元画像のURLは、クリック後にGoogle側の処理で初めてリンクへ入ることがある
  const waitForOriginalUrl = async (img) => {
    const deadline = Date.now() + WAIT_MS;
    let url;
    while (!(url = originalUrl(img)) && Date.now() < deadline) await sleep(100);
    return url;
  };

  // ページのfetchはCORSで多くの配信元に拒否されるため、拡張機能の権限で取得する
  const fetchImage = (url) =>
    url.startsWith("data:")
      ? fetch(url).then((res) => res.blob())
      : new Promise((resolve, reject) => {
          GM_xmlhttpRequest({
            method: "GET",
            url,
            responseType: "blob",
            anonymous: true,
            timeout: 30000,
            onload: ({ status, response }) =>
              status >= 200 && status < 300 && response?.type.startsWith("image/")
                ? resolve(response)
                : reject(new Error(`HTTP ${status} ${response?.type}`)),
            onerror: () => reject(new Error("通信エラー")),
            ontimeout: () => reject(new Error("タイムアウト")),
          });
        });

  const save = async (url) => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(await fetchImage(url));
    link.download = "";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  };

  const onClick = async (event) => {
    // save()が発火するプログラム上のclickを拾うと無限に処理が続く
    if (!enabled || !event.isTrusted || event.target === toggle) return;
    const img = findImage(event);
    if (!img) return;

    event.preventDefault();
    let url = originalUrl(img);
    // URLが未確定のときは、Google側のclick処理にURLを用意させるため伝播を止めない
    if (url) event.stopImmediatePropagation();

    notify("取得中…");
    url ??= await waitForOriginalUrl(img);
    const thumbnailOnly = !url;
    url ??= img.currentSrc || img.src;
    try {
      await save(url);
      notify(thumbnailOnly ? "縮小版を保存しました" : "保存しました");
    } catch (error) {
      console.warn("保存できませんでした:", url, error);
      GM_openInTab(url, { active: false });
      notify("保存できないため別タブで開きました");
    }
  };

  // 常に有効だと通常の検索操作まで横取りするため、使うときだけONにする
  let enabled = false;
  const toggle = document.createElement("button");
  const render = () => {
    toggle.textContent = `クリック保存: ${enabled ? "ON" : "OFF"}`;
    toggle.style.background = enabled ? "#188038" : "#666";
  };
  toggle.style.cssText =
    "position:fixed;right:16px;bottom:16px;z-index:2147483647;padding:10px 14px;" +
    "color:#fff;font:14px sans-serif;border:0;border-radius:6px;cursor:pointer";
  toggle.addEventListener("click", () => {
    enabled = !enabled;
    render();
  });
  render();
  document.body.append(toggle);
  document.addEventListener("click", onClick, true);
})();
