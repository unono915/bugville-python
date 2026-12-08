// Pyodide 워커 관리: 준비 상태, 실행 요청, 시간 초과 시 워커 재시작
export class PyRunner {
  constructor(url, en) { this.url = url; this.en = en; this.ready = false; this.seq = 0; this.pending = new Map(); this.waiters = []; }
  start() {
    this.ready = false;
    this.w = new Worker(this.url, { type: "module" });
    this.w.onmessage = (e) => {
      const m = e.data;
      if (m.type === "ready") { this.ready = true; this.onReady && this.onReady(m.version); this.waiters.splice(0).forEach((f) => f()); }
      else if (m.type === "initError") { this.onError && this.onError(m.error); }
      else if (m.type === "result") { const p = this.pending.get(m.id); if (p) { this.pending.delete(m.id); p(m); } }
    };
    this.w.postMessage({ type: "init" });
  }
  whenReady() { return this.ready ? Promise.resolve() : new Promise((r) => this.waiters.push(r)); }
  async run(code, scenarios, ambient = []) {
    await this.whenReady();
    const id = ++this.seq;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        // 상한을 넘겨도 멈추지 않으면 워커를 새로 띄운다
        this.pending.delete(id); this.w.terminate(); this.start();
        const msg = this.en ? "Your code took too long and was stopped." : "코드가 너무 오래 걸려서 멈췄어요. 끝나지 않는 반복이 있는지 확인해 보세요.";
        resolve({ results: scenarios.map(() => ({ out: "", error: msg, line: 0, ok: false })), ambient: ambient.map(() => null) });
      }, 10000);
      this.pending.set(id, (m) => { clearTimeout(timer); resolve(m); });
      this.w.postMessage({ type: "run", id, code, scenarios, ambient, en: this.en });
    });
  }
}
