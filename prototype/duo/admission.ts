// 外からの接続が集中しても、入室前の1人がほかの人の枠まで占有しないようにする。
export class JoinLimit {
  private pending = new Map<string, number>();
  private attempts = new Map<string, number>();
  private total = 0;
  private resetAt = 0;

  reserve(address: string, now: number) {
    if (now >= this.resetAt) {
      this.attempts.clear();
      this.resetAt = now + 10_000;
    }
    const count = this.pending.get(address) ?? 0;
    const attempts = this.attempts.get(address) ?? 0;
    if (count >= 4 || this.total >= 24 || attempts >= 16) return null;
    this.attempts.set(address, attempts + 1);
    this.pending.set(address, count + 1);
    this.total++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.total--;
      const remaining = this.pending.get(address)! - 1;
      if (remaining) this.pending.set(address, remaining);
      else this.pending.delete(address);
    };
  }
}
