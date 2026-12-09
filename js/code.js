// 완료 코드: 시드·난이도·챕터·해결 수·일감 수·실행 횟수 + 닉네임으로 만든 체크섬.
// 가벼운 과제 확인용이다 (마음먹고 위조하는 것까지 막지는 못한다).
export const LEVELS = ["easy", "normal", "hard"];
const b36 = (x) => x.toString(36).toUpperCase();
function hash(body, nick) {
  let h = 2166136261;
  for (const ch of body + "|" + (nick || "") + "|bugville") { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return b36(h).slice(0, 4);
}
export function makeCode({ seed, level, chapters, solved, total, runs, nick }) {
  const mask = chapters.reduce((a, c) => a | (1 << (c - 1)), 0);
  const body = `${seed}${LEVELS.indexOf(level)}${b36(mask).padStart(3, "0")}${b36(solved)}${b36(total)}${b36(Math.min(runs, 35))}`;
  return `BV-${body.slice(0, 4)}-${body.slice(4)}-${hash(body, nick)}`;
}
// 코드를 풀어서 내용과 닉네임 일치 여부를 돌려준다. 형식이 틀리면 null.
export function readCode(code, nick) {
  const m = String(code).trim().toUpperCase().match(/^BV-(\d{4})-([0-2])([0-9A-Z]{3})([0-9A-Z])([0-9A-Z])([0-9A-Z])-([0-9A-Z]{1,4})$/);
  if (!m) return null;
  const [, seed, lv, mask, d, n, r, h] = m;
  const bits = parseInt(mask, 36);
  const chapters = [];
  for (let c = 1; c <= 9; c++) if (bits & (1 << (c - 1))) chapters.push(c);
  const body = `${seed}${lv}${mask}${d}${n}${r}`;
  return { seed, level: LEVELS[Number(lv)], chapters, solved: parseInt(d, 36), total: parseInt(n, 36), runs: parseInt(r, 36), ok: hash(body, nick) === h };
}
