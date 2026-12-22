// Google画像検索のConsoleに貼り付け、クリックで画像を選び、
// 右下のボタンでコピーしたコマンドをMacのターミナルで実行すると、まとめて保存される。
// ページ内のJSからはCORSを許可しない配信元の画像を保存できないため、取得はcurlに任せる。
(() => {
  // 旧版が残っていると、クリックを先に横取りされる
  window.__clickDownload?.stop();
  const KEY = "__clickCollect";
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

  const selected = new Map();
  const button = document.createElement("button");
  button.style.cssText =
    "position:fixed;right:16px;bottom:16px;z-index:2147483647;padding:12px 16px;" +
    "background:#188038;color:#fff;font:14px sans-serif;border:0;border-radius:6px;cursor:pointer";
  const render = () => (button.textContent = `${selected.size}枚を保存するコマンドをコピー`);
  render();
  document.body.append(button);

  // URLは外部サイト由来なので、シェルに解釈される余地を残さない
  const quote = (text) => `'${text.replaceAll("'", "'\\''")}'`;

  const buildCommand = () => {
    const dir = `~/Downloads/images_${Date.now()}`;
    const targets = [...new Set(selected.values())].map((url, index) => {
      const ext = new URL(url).pathname.match(/\.(jpe?g|png|gif|webp|avif)$/i)?.[1] ?? "jpg";
      return `-o ${String(index + 1).padStart(3, "0")}.${ext.toLowerCase()} ${quote(url)}`;
    });
    return (
      `mkdir -p ${dir} && (cd ${dir} && ` +
      `curl -gfL --proto '=http,https' --max-time 60 -A 'Mozilla/5.0' ${targets.join(" ")}; open ${dir})`
    );
  };

  const onCopy = async () => {
    if (!selected.size) return notify("先に画像をクリックして選んでください");
    const command = buildCommand();
    console.log(command);
    try {
      await navigator.clipboard.writeText(command);
      notify("コピーしました。ターミナルに貼り付けてEnterを押してください");
    } catch {
      notify("コピーできません。Consoleに表示したコマンドを使ってください");
    }
  };
  button.addEventListener("click", onCopy);

  const deselect = (img) => {
    selected.delete(img);
    img.style.outline = "";
    render();
  };

  const onClick = async (event) => {
    if (!event.isTrusted || event.target === button) return;
    const img = findImage(event);
    if (!img) return;

    event.preventDefault();
    if (selected.has(img)) {
      event.stopImmediatePropagation();
      return deselect(img);
    }
    let url = originalUrl(img);
    // URLが未確定のときは、Google側のclick処理にURLを用意させるため伝播を止めない
    if (url) event.stopImmediatePropagation();
    url ??= await waitForOriginalUrl(img);
    if (!url || !/^https?:/.test(url)) return notify("元画像のURLが見つかりませんでした");

    selected.set(img, new URL(url).href);
    img.style.outline = "4px solid #188038";
    img.style.outlineOffset = "-4px";
    render();
  };

  document.addEventListener("click", onClick, true);
  window[KEY] = {
    stop() {
      document.removeEventListener("click", onClick, true);
      [...selected.keys()].forEach(deselect);
      button.remove();
      toast.remove();
      delete window[KEY];
      console.log("画像の選択: OFF");
    },
  };
  notify("画像をクリックして選んでください");
})();
