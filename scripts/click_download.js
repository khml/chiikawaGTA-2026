// Google画像検索のページで開発者ツールのConsoleに貼り付けると、
// クリックした画像がダウンロードされる。もう一度貼り付けると解除する。
(() => {
  const KEY = "__clickDownload";
  if (window[KEY]) {
    window[KEY].stop();
    return;
  }

  const WAIT_MS = 2500;
  const MIN_SIZE = 50;
  const onGoogle = /(^|\.)google\./.test(location.hostname);
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const toast = document.createElement("div");
  toast.style.cssText =
    "position:fixed;left:16px;bottom:16px;z-index:2147483647;padding:10px 14px;" +
    "background:#222;color:#fff;font:14px sans-serif;border-radius:6px;pointer-events:none";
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

  const save = async (url) => {
    const res = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
    const blob = await res.blob();
    if (!res.ok || !blob.type.startsWith("image/")) throw new Error(`HTTP ${res.status} ${blob.type}`);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  };

  const onClick = async (event) => {
    // save()が発火するプログラム上のclickを拾うと無限に処理が続く
    if (!event.isTrusted) return;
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
      // 配信元がCORSを許可しない画像は、ページ内のJSから保存する手段がない
      console.warn("直接保存できませんでした:", url, error);
      const tab = window.open(url, "_blank");
      if (tab) tab.opener = null;
      notify(tab ? "直接保存できないため別タブで開きました" : "保存できません。URLをConsoleに表示しました");
    }
  };

  document.addEventListener("click", onClick, true);
  window[KEY] = {
    stop() {
      document.removeEventListener("click", onClick, true);
      toast.remove();
      delete window[KEY];
      console.log("クリックダウンロード: OFF");
    },
  };
  notify("クリックダウンロード: ON");
})();
