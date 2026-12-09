// 가벼운 코드 편집기: 투명 textarea 위에 문법 색 pre를 겹친다. 자동 들여쓰기·Tab 4칸·줄 강조.
const KW = /\b(if|elif|else|for|while|in|not|and|or|def|return|break|continue|pass|True|False|None)\b/g;
const FN = /\b(print|input|int|str|float|len|range|list|dict|sum|max|min|abs|round|sorted)\b(?=\()/g;
const NL = String.fromCharCode(10);
function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function highlightLine(line) {
  // 문자열·주석을 먼저 떼어 내고 나머지에 키워드 색을 입힌다
  let out = "", i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === "#") { out += `<span class="c">${esc(line.slice(i))}</span>`; break; }
    if (ch === '"' || ch === "'") {
      let j = i + 1; while (j < line.length && line[j] !== ch) j++;
      out += `<span class="s">${esc(line.slice(i, j + 1))}</span>`; i = j + 1; continue;
    }
    let j = i; while (j < line.length && line[j] !== "#" && line[j] !== '"' && line[j] !== "'") j++;
    out += esc(line.slice(i, j)).replace(KW, '<span class="k">$1</span>').replace(FN, '<span class="f">$1</span>').replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="n">$1</span>');
    i = j;
  }
  return out;
}
export class Editor {
  constructor(ta, hl, gutter, bg, wrap) {
    Object.assign(this, { ta, hl, gutter, bg, wrap });
    this.hintLines = []; this.errLines = [];
    ta.addEventListener("input", () => this.render(true));
    ta.addEventListener("keydown", (e) => this.key(e));
  }
  set(code) { this.ta.value = code.replace(/\n$/, ""); this.lineCount = undefined; this.render(false); }
  get() { return this.ta.value + "\n"; }
  mark(hint, err) { this.hintLines = hint; this.errLines = err; this.render(false); }
  // 줄을 넣거나 지우면 힌트 줄 번호를 그만큼 옮긴다 (커서 아래 줄만)
  shiftHints(lines) {
    const delta = lines.length - (this.lineCount ?? lines.length);
    if (!delta || !this.hintLines.length) return;
    const caret = this.ta.value.slice(0, this.ta.selectionStart).split(NL).length;
    const from = delta > 0 ? caret - delta : caret;
    this.hintLines = this.hintLines
      .filter((h) => delta > 0 || h <= from || h > from - delta)
      .map((h) => (h > from ? h + delta : h));
  }
  render(changed) {
    const lines = this.ta.value.split("\n");
    if (changed) { this.errLines = []; this.shiftHints(lines); } // 고치기 시작하면 지난 실행의 오류 표시는 지운다
    this.lineCount = lines.length;
    this.hl.innerHTML = lines.map(highlightLine).join("\n") + "\n";
    this.gutter.textContent = lines.map((_, i) => i + 1).join("\n");
    this.bg.innerHTML = lines.map((_, i) => `<div class="${this.errLines.includes(i + 1) ? "err" : this.hintLines.includes(i + 1) ? "hint" : ""}"></div>`).join("");
    this.ta.style.height = this.hl.offsetHeight + "px";
    this.ta.style.width = Math.max(this.hl.scrollWidth, this.wrap.clientWidth) + "px";
    if (changed) this.onChange && this.onChange(this.get());
  }
  insert(text) {
    this.ta.focus();
    if (!document.execCommand("insertText", false, text)) this.ta.setRangeText(text, this.ta.selectionStart, this.ta.selectionEnd, "end");
    this.render(true);
  }
  // 줄바꿈: 현재 줄의 들여쓰기를 잇고, 콜론(:)으로 끝나면 4칸 더
  newline() {
    const ta = this.ta;
    const start = ta.value.lastIndexOf(NL, ta.selectionStart - 1) + 1;
    const line = ta.value.slice(start, ta.selectionStart);
    let indent = line.match(/^ */)[0];
    if (/:\s*(#.*)?$/.test(line)) indent += "    ";
    this.insert(NL + indent);
  }
  // 내어쓰기: 현재 줄 앞의 공백을 최대 4칸 지운다
  dedent() {
    const ta = this.ta; ta.focus();
    const caret = ta.selectionStart;
    const start = ta.value.lastIndexOf(NL, caret - 1) + 1;
    const n = ta.value.slice(start, start + 4).match(/^ */)[0].length;
    if (!n) return;
    ta.setSelectionRange(start, start + n);
    if (!document.execCommand("delete")) ta.setRangeText("", start, start + n, "start");
    ta.setSelectionRange(Math.max(start, caret - n), Math.max(start, caret - n));
    this.render(true);
  }
  key(e) {
    if (e.key === "Tab") { e.preventDefault(); if (e.shiftKey) this.dedent(); else this.insert("    "); }
    else if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); this.newline(); }
  }
}
