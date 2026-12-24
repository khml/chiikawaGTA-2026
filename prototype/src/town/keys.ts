/** 押し続けと、ブラウザの近道の組み合わせには反応しない、1回押しのキー。 */
export function onKey(code: string, action: () => void) {
  addEventListener("keydown", (event) => {
    if (event.code === code && !(event.repeat || event.metaKey || event.ctrlKey || event.altKey)) action();
  });
}
