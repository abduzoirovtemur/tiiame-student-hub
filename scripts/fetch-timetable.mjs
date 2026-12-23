/* Edupage'dagi ochiq jadvalni timetable.js ga yig'adi. Ishga tushirish: node scripts/fetch-timetable.mjs */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const BASE = "https://tiiame.edupage.org/timetable/server/";
const OUT = fileURLToPath(new URL("../timetable.js", import.meta.url));

export function compact(tables) {
  const T = Object.fromEntries(tables.map((t) => [t.id, t.data_rows]));
  const byId = (k) => new Map(T[k].map((x) => [x.id, x]));
  const lessons = byId("lessons"), subjects = byId("subjects"), teachers = byId("teachers"), rooms = byId("classrooms");
  const clean = (s) => String(s ?? "").replace(/['`ʻʼ’]/g, "‘").replace(/([^oOgG])‘/g, "$1'").replace(/\s+/g, " ").trim();

  /* Fakultet boshlanishini Edupage ro'yxatidagi shu yozuvlar bildiradi */
  const MARK = ["Gidromelioratsiya", "GTQ", "QXM", "EvaH", "Energetika", "YRK", "Iqtisodiyot"];
  const G = [], groupAt = new Map();
  let fac = -1;
  T.classes.forEach((c) => {
    const at = MARK.indexOf(c.name.trim());
    if (at >= 0) { fac = at; return; }
    if (!/^\d\d-\d\d/.test(c.name) || fac < 0) return;
    groupAt.set(c.id, G.length);
    G.push([c.name.replace(/['`ʻʼ’]/g, "‘").replace(/ \((10-semestr|11\+amaliyot)\)/, "").replace(/\s+/g, " ").trim(), fac, c.id]);
  });

  const pool = () => { const list = [], at = new Map(); return { list, add(key, v) { if (!at.has(key)) { at.set(key, list.length); list.push(v); } return at.get(key); } }; };
  const S = pool(), O = pool(), R = pool();
  const shorts = {};
  T.teachers.forEach((t) => { const k = clean(t.short); (shorts[k] ||= new Set()).add(clean(t.name)); });
  const teacher = (id) => { const t = teachers.get(id); if (!t) return null; const s = clean(t.short), v = shorts[s].size > 1 ? clean(t.name) : s; return v ? O.add(v, v) : null; };
  const room = (id) => {
    const r = rooms.get(id);
    if (!r || r.short.trim() === "-") return null;
    const m = /^(.*?)\s*\(\s*(MaA|Ma|MA|M zali|KL|K|A|L|\d+)\s*\)\s*(\d+)?/.exec(r.short);
    let name = clean(m ? m[1] : r.short.replace(/\)\d+$/, ")")).replace(/\s*-\s*(?=\d)/, "-").replace(/^А-/, "A-");
    const kind = !m || /^\d/.test(m[2]) ? "" : m[2][0].toUpperCase();
    return R.add(name, [name, m ? +(m[3] || (/^\d/.test(m[2]) ? m[2] : 0)) : 0, kind]);
  };
  const KIND = { ma: "M", m: "M", a: "A", l: "L", lab: "L", s: "S" };
  const subject = (id) => {
    const n = clean(subjects.get(id)?.name), m = /^(.*?)\s*\((ma|m|a|l|lab|s)\)$/i.exec(n);
    const name = m ? m[1] : n;
    return [S.add(name, name), m ? KIND[m[2].toLowerCase()] : "X"];
  };

  /* Dars: [kun, juftlik, hafta (0 har hafta, 1 A, 2 B), fan, tur, [xona], [o'qituvchi], [guruh]] */
  const C = T.cards.flatMap((c) => {
    const l = lessons.get(c.lessonid), d = String(c.days).indexOf("1") + 1, p = +c.period;
    if (!l || !d || !p) return [];
    const g = l.classids.map((id) => groupAt.get(id)).filter((x) => x !== undefined);
    const [s, t] = subject(l.subjectid);
    return [[d, p, { 10: 1, "01": 2 }[c.weeks] || 0, s, t, c.classroomids.map(room).filter((x) => x !== null), l.teacherids.map(teacher).filter((x) => x !== null), g]];
  }).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[3] - b[3]);
  return { G, S: S.list, O: O.list, R: R.list, C };
}

async function call(path, fn, args) {
  const res = await fetch(`${BASE}${path}?__func=${fn}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ __args: args, __gsh: "00000000" }), signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`${fn}: HTTP ${res.status}`);
  return (await res.json()).r;
}

async function main() {
  const now = new Date(Date.now() + 5 * 36e5), today = now.toISOString().slice(0, 10);
  const year = now.getUTCFullYear() - (now.getUTCMonth() < 7 ? 1 : 0);
  const { regular } = await call("ttviewer.js", "getTTViewerData", [null, year]);
  const tt = String(regular?.default_num || "");
  if (!tt) throw new Error("Amaldagi jadval raqami topilmadi");
  const data = compact((await call("regulartt.js", "regularttGetData", [null, tt])).dbiAccessorRes.tables);
  /* Chala javob ishlab turgan faylni buzmasin */
  if (data.G.length < 100 || data.C.length < 500 || new Set(data.G.map((g) => g[1])).size !== 7) throw new Error(`Ma'lumot to'liq emas: ${data.G.length} guruh, ${data.C.length} dars`);
  const body = JSON.stringify(data), old = await readFile(OUT, "utf8").catch(() => "");
  if (old.includes(body.slice(1))) { console.log("O'zgarish yo'q"); return; }
  await writeFile(OUT, `window.TSH_TT={"updated":"${today}","tt":"${tt}",${body.slice(1)};\n`);
  console.log(`${data.G.length} guruh, ${data.C.length} dars saqlandi`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main().catch((e) => {
    /* Edupage'ga ulanib bo'lmasa, eski fayl qoladi; ma'lumot xatosi esa xato bo'lib chiqadi */
    if (e.message !== "fetch failed" && e.name !== "TimeoutError") throw e;
    console.log(`::warning::Edupage'ga ulanib bo'lmadi, jadval yangilanmadi (${e.cause?.code || e.name})`);
  });
}
