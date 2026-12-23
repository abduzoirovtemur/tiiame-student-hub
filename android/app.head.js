/* Ilova ichida jadvalni to'g'ridan-to'g'ri Edupage'dan yangilaydi (kuniga bir marta) */
try {
  const old = JSON.parse(TSHApp.takeLegacy() || "{}");
  Object.keys(old).forEach((k) => { if (k.startsWith("tsh.") && localStorage.getItem(k) === null) localStorage.setItem(k, old[k]); });
} catch (e) {}
window.TSH_APP = (() => {
  const KEY = "tsh.tt", CHECK = "tsh.ttCheck", waiting = {};
  let seq = 0, shown = "";
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const body = ({ G, S, O, R, C }) => JSON.stringify([G, S, O, R, C]);
  const post = (path, fn, args) => new Promise((resolve, reject) => {
    const id = ++seq;
    waiting[id] = (text) => { try { resolve(JSON.parse(text).r); } catch (e) { reject(e); } };
    TSHApp.post(id, `${path}?__func=${fn}`, JSON.stringify({ __args: args, __gsh: "00000000" }));
  });
  /* O'z guruhidagi farq: eski va yangi darslar ro'yxati solishtiriladi */
  const rows = () => (sel.g && !Array.isArray(custom[schedKey()]) ? lessons().map((l) => `${DAYS[l.d - 1]} ${SLOTS[l.p - 1][0]}: ${l.s}${l.r ? `, ${l.r}` : ""}${l.w ? ` (${"AB"[l.w - 1]} hafta)` : ""}`) : []);
  function diff(was, now) {
    const gone = was.filter((x) => !now.includes(x)), added = now.filter((x) => !was.includes(x)), box = $("#ttDiff");
    if (!was.length || !(gone.length + added.length)) return;
    const list = (title, items) => (items.length ? `<p class="mt-2 font-bold">${title}</p><ul class="list-disc pl-5">${items.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>` : "");
    box.innerHTML = `<div class="rounded-md bg-[#fde68a] p-4 text-navy" role="status"><div class="flex items-start justify-between gap-3"><h2 class="text-2xl font-extrabold leading-tight">Jadvalingiz o‘zgardi</h2><button type="button" class="ico" aria-label="Yopish">✕</button></div>${list("Yangi", added)}${list("Olib tashlandi", gone)}</div>`;
    box.hidden = false;
    box.querySelector("button").onclick = () => { box.hidden = true; };
  }
  async function refresh() {
    if (Date.now() - (read(CHECK) || 0) < 20 * 36e5) return;
    const now = new Date(Date.now() + 5 * 36e5), year = now.getUTCFullYear() - (now.getUTCMonth() < 7 ? 1 : 0);
    const { regular } = await post("ttviewer.js", "getTTViewerData", [null, year]);
    const tt = String(regular.default_num || "");
    const data = compact((await post("regulartt.js", "regularttGetData", [null, tt])).dbiAccessorRes.tables);
    if (!tt || data.G.length < 100 || data.C.length < 500 || new Set(data.G.map((g) => g[1])).size !== 7) return;
    write(CHECK, Date.now());
    const changed = body(data) !== shown, fresh = { updated: now.toISOString().slice(0, 10), tt, ...data };
    shown = body(data);
    write(KEY, fresh);
    const was = rows();
    applyTimetable(fresh);
    if (changed) { toast("Dars jadvali yangilandi"); diff(was, rows()); }
  }
  return {
    done(id) { const f = waiting[id]; delete waiting[id]; if (f) f(TSHApp.take(id)); },
    pick(bundled) {
      const own = read(KEY), data = own && own.C && own.updated >= bundled.updated ? own : bundled;
      shown = body(data);
      setTimeout(() => refresh().catch(() => {}), 1500);
      return data;
    }
  };
})();
