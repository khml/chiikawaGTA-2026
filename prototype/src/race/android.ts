type Startup = {
  version: string;
  android: string;
  model: string;
  webView: string;
  processMs?: number;
  interrupted: boolean;
};

type TitleChannel = {
  onmessage: (event: MessageEvent<string>) => void;
  postMessage: (message: "title") => void;
};

/** 画面に4台を描いた通知だけを送る。古いWebViewでもレースへ移れるようにする。 */
export function titleShown(): Promise<Startup | null> {
  const startup = (window as Window & { RaceStartup?: TitleChannel }).RaceStartup;
  if (!startup) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timeout = setTimeout(() => resolve(null), 10000);
    startup.onmessage = (event) => {
      clearTimeout(timeout);
      resolve(JSON.parse(event.data));
    };
    startup.postMessage("title");
  });
}
