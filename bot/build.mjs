/* Saytdagi timetable.js va index.html'dan bot o'qiydigan kichik JSON fayllarni yig'adi: data/ */
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { SLOTS, DAYS, esc, normalize } from "./src/text.js";

const HERE = fileURLToPath(new URL(".", import.meta.url)), ROOT = `${HERE}../`, OUT = `${HERE}data/`;
const TYPES = { M: "ma'ruza", A: "amaliy", L: "laboratoriya", S: "seminar", X: "boshqa" };
const loadTT = (text) => { const w = { window: {} }; vm.runInNewContext(text, w); return w.window.TSH_TT; };
const T = loadTT(readFileSync(`${ROOT}timetable.js`, "utf8"));
if (!T?.C?.length || T.G.length < 100) throw new Error("timetable.js to'liq emas");

const page = [`${ROOT}index.html`, `${ROOT}tiiame_student_hub.html`].find(existsSync), html = readFileSync(page, "utf8");
const pull = (name) => {
  const at = html.indexOf(`const ${name} = [`), end = html.indexOf("\n];", at);
  if (at < 0 || end < 0) throw new Error(`${name} topilmadi`);
  return JSON.parse(JSON.stringify(vm.runInNewContext(`(${html.slice(html.indexOf("[", at), end + 2)})`)));
};
const pullObj = (name) => { const at = html.indexOf(`const ${name} = {`), end = html.indexOf("\n};", at); return at < 0 ? {} : JSON.parse(JSON.stringify(vm.runInNewContext(`(${html.slice(html.indexOf("{", at), end + 2)})`))); };

rmSync(OUT, { recursive: true, force: true });
["g", "o", "day", "slot", "free"].forEach((d) => mkdirSync(OUT + d, { recursive: true }));
const put = (name, data) => writeFileSync(`${OUT}${name}.json`, JSON.stringify(data));

const wk = (w) => (w ? `, ${"AB"[w - 1]} hafta` : "");
const lessonsOf = (tt) => {
  const map = new Map(tt.G.map((g) => [g[0], []]));
  tt.C.forEach(([d, p, w, s, t, r, o, g]) => g.forEach((i) => map.get(tt.G[i][0]).push({ d, p, w, s: tt.S[s], t, r: r.map((x) => tt.R[x][0]).join(" / "), o: o.map((x) => tt.O[x]).join(" / ") })));
  for (const list of map.values()) list.sort((a, b) => a.d - b.d || a.p - b.p || a.w - b.w);
  return map;
};
const row = (l) => `<b>${SLOTS[l.p - 1][0]}</b> ${esc(l.s)} (${TYPES[l.t]}${wk(l.w)})${l.r ? `\n     📍 ${esc(l.r)}` : ""}${l.o ? `${l.r ? ", " : "\n     "}${esc(l.o)}` : ""}`;
const flat = (l) => `${DAYS[l.d - 1]} ${SLOTS[l.p - 1][0]}: ${esc(l.s)}${l.r ? `, ${esc(l.r)}` : ""}${wk(l.w)}`;

/* Oldingi nusxa git tarixidan olinadi: jadval o'zgarganda farq ko'rsatiladi */
let before = null;
try {
  const git = (...a) => execFileSync("git", ["-C", ROOT, ...a], { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] });
  const [, prev] = git("log", "-2", "--format=%H", "--", "timetable.js").trim().split("\n");
  if (prev) before = lessonsOf(loadTT(git("show", `${prev}:timetable.js`)));
} catch (e) { before = null; }

const now = lessonsOf(T), groups = {}, day = [1, 2, 3, 4, 5, 6].map(() => ({})), slot = {};
T.G.forEach(([name, fac], i) => {
  const list = now.get(name), hash = createHash("sha256").update(JSON.stringify(list)).digest("hex").slice(0, 8);
  groups[name] = [i, hash, fac];
  const week = [1, 2, 3, 4, 5, 6].map((d) => list.filter((l) => l.d === d).map(row).join("\n"));
  week.forEach((t, d) => { if (t) day[d][name] = t; });
  for (const l of list) ((slot[`${l.d}-${l.p}`] ||= {})[name] ||= []).push(`${esc(l.s)} (${TYPES[l.t]}${wk(l.w)})${l.r ? `\n📍 ${esc(l.r)}` : ""}${l.o ? `, ${esc(l.o)}` : ""}`);
  const old = before?.get(name)?.map(flat), cur = list.map(flat);
  put(`g/${i}`, { name, week, add: old ? cur.filter((x) => !old.includes(x)) : [], del: old ? old.filter((x) => !cur.includes(x)) : [] });
});
put("groups", groups);
day.forEach((x, d) => put(`day/${d + 1}`, x));
for (let d = 1; d <= 6; d++) for (let p = 1; p <= 6; p++) {
  const x = slot[`${d}-${p}`] || {};
  put(`slot/${d}-${p}`, Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v.join("\n\n")])));
}

put("teachers", T.O);
const byO = T.O.map(() => []);
T.C.forEach((c) => c[6].forEach((o) => byO[o].push(c)));
byO.forEach((list, i) => put(`o/${i}`, { name: T.O[i], week: [1, 2, 3, 4, 5, 6].map((d) => list.filter((c) => c[0] === d).sort((a, b) => a[1] - b[1]).map(([, p, w, s, t, r, , g]) => {
  const names = g.map((x) => T.G[x][0]);
  return `<b>${SLOTS[p - 1][0]}</b> ${esc(T.S[s])} (${TYPES[t]}${wk(w)})\n     📍 ${esc(r.map((x) => T.R[x][0]).join(" / ") || "xona yozilmagan")}, ${esc(names.slice(0, 3).join(", "))}${names.length > 3 ? ` +${names.length - 3}` : ""}`;
}).join("\n")) }));

const busy = new Set(T.C.flatMap((c) => c[5].map((r) => `${c[0]}/${c[1]}/${r}`)));
for (let d = 1; d <= 6; d++) for (let p = 1; p <= 6; p++) {
  const b = {};
  T.R.forEach(([name, , kind], i) => {
    const bld = /^([A-Z]|\d+)-/.exec(name)?.[1];
    if (!bld || kind === "L" || busy.has(`${d}/${p}/${i}`)) return;
    let e = p; while (e < 6 && !busy.has(`${d}/${e + 1}/${i}`)) e++;
    (b[bld] ||= []).push([name, SLOTS[e - 1][1]]);
  });
  for (const k in b) b[k].sort((x, y) => x[0].localeCompare(y[0], "en", { numeric: true }));
  put(`free/${d}-${p}`, b);
}

const SOURCES = pullObj("SOURCES");
put("faq", pull("FAQS").map((f) => ({ Q: f.question, A: f.answer, L: SOURCES[f.src]?.[1] || "", q: normalize(f.question), k: normalize(`${f.keywords} ${f.category}`), a: normalize(f.answer) })));
put("meta", { updated: T.updated, dates: pull("DATES").map(({ id, t, from, to }) => ({ id, t, from: from || "", to })) });
console.log(`${T.G.length} guruh, ${T.O.length} o'qituvchi, jadval ${T.updated}${before ? ", farq hisoblandi" : ""}`);
