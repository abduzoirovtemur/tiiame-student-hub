import { SLOTS, DAYS, START, esc, human, squash, searchFaq } from "./text.js";

const HOLIDAYS = new Set(["01-01", "03-08", "03-21", "05-09", "09-01", "10-01", "12-08"]);
const REPORT = "https://t.me/+QBVSebhrNUA2NzQ6";
const PER_RUN = 40; // bepul tarifda bitta ishga tushishda tashqariga 50 ta so'rov
const HELP = `<b>Nimalar qila olaman</b>

/bugun, /ertaga, /hafta: dars jadvali
/xona: hozir bo‘sh xonalar
/ustoz Familiya: o‘qituvchi jadvali
/muddat: kontrakt va ariza muddatlari
/guruh 25-01 IQT: guruhni almashtirish
/sozlama: eslatmalar
/stop: ma'lumotimni o‘chirish

Savolingizni oddiy matn bilan yozsangiz ham bo‘ladi: «stipendiya qachon tushadi».

Bu norasmiy bot. HEMIS paroli so‘ralmaydi, uni hech kimga yubormang.`;

const cache = new Map();
async function data(env, name) {
  if (cache.has(name)) return cache.get(name);
  const res = await env.ASSETS.fetch(`https://a/${name}.json`);
  if (!res.ok) throw new Error(`data ${name}: ${res.status}`);
  const x = await res.json();
  if (cache.size > 60) cache.clear();
  cache.set(name, x);
  return x;
}

async function tg(env, method, body) {
  const res = await fetch(`${env.TG_API}/bot${env.BOT_TOKEN}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return res.json().catch(() => ({ ok: false, error_code: res.status }));
}
const kb = (rows) => ({ inline_keyboard: rows.filter((r) => r.length) });
const msg = (chat, text, markup) => ({ chat_id: chat, text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, ...(markup ? { reply_markup: markup } : {}) });
/* Telegram chegarasi 4096 belgi: uzun matn bo'sh qatordan bo'linadi */
export function parts(text, max = 3900) {
  const out = [""];
  for (const p of text.split("\n\n")) { const last = out.at(-1); if (last && last.length + p.length > max) out.push(p); else out[out.length - 1] = last ? `${last}\n\n${p}` : p; }
  return out;
}
async function send(env, chat, text, markup) {
  const list = parts(text);
  for (let i = 0; i < list.length; i++) await tg(env, "sendMessage", msg(chat, list[i], i === list.length - 1 ? markup : null));
}

export function clock(ms) {
  const d = new Date(ms + 5 * 36e5);
  return { date: d.toISOString().slice(0, 10), dow: d.getUTCDay() || 7, min: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
const plus = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
const left = (iso, date) => Math.round((Date.parse(iso) - Date.parse(date)) / 864e5);
const isOff = (date) => HOLIDAYS.has(date.slice(5));

const getChat = (env, chat) => env.DB.prepare("SELECT * FROM chats WHERE chat = ?").bind(chat).first();
async function setGroup(env, chat, team, name) {
  const g = (await data(env, "groups"))[name];
  if (!g) return false;
  await env.DB.prepare("INSERT INTO chats (chat, team, grp, hash, remind, digest) VALUES (?1, ?2, ?3, ?4, ?5, ?2) ON CONFLICT (chat) DO UPDATE SET grp = ?3, hash = ?4").bind(chat, team ? 1 : 0, name, g[1], team ? 0 : 1).run();
  return true;
}

async function findGroups(env, q) {
  const s = squash(q), names = Object.keys(await data(env, "groups"));
  if (s.length < 2) return [];
  const hits = names.filter((n) => squash(n).includes(s)), exact = hits.filter((n) => squash(n) === s);
  return exact.length ? exact : hits;
}
const pick = (code, items) => { const rows = []; items.forEach((x, i) => { if (i % 2 === 0) rows.push([]); rows.at(-1).push({ text: x[1], callback_data: `${code}:${x[0]}` }); }); return rows; };

const dayRow = (code, id, d) => [1, 2, 3, 4, 5, 6].map((n) => ({ text: n === d ? `• ${DAYS[n - 1].slice(0, 2)}` : DAYS[n - 1].slice(0, 2), callback_data: `${code}:${id}:${n}` }));
const site = (env, name) => (env.SITE ? `${env.SITE}?g=${encodeURIComponent(name)}` : "");
async function dayView(env, name, d, now, team) {
  const g = (await data(env, "groups"))[name];
  if (!g) return { text: `${esc(name)} hozirgi jadvalda yo‘q. /guruh bilan qayta tanlang.` };
  const { week } = await data(env, `g/${g[0]}`), when = d === now.dow ? ", bugun" : d === (now.dow % 7) + 1 ? ", ertaga" : "";
  const text = `<b>${DAYS[d - 1]}${when}</b> · ${esc(name)}\n\n${d === 7 || !week[d - 1] ? "Dars yo‘q." : week[d - 1]}`;
  return { text, markup: kb([dayRow("v", name, d), env.SITE && !team ? [{ text: "To‘liq ilovani ochish", web_app: { url: site(env, name) } }] : []]) };
}
async function weekText(env, name) {
  const g = (await data(env, "groups"))[name], { week } = await data(env, `g/${g[0]}`), { updated } = await data(env, "meta");
  return `<b>${esc(name)}</b>, haftalik jadval\n\n${week.map((t, i) => t && `<b>${DAYS[i].toUpperCase()}</b>\n${t}`).filter(Boolean).join("\n\n") || "Edupage’da bu guruhga dars kiritilmagan."}\n\nEdupage nusxasi: ${human(updated)}`;
}
async function teacherView(env, i, d, now) {
  const o = await data(env, `o/${i}`), days = o.week.map((t, k) => (t ? DAYS[k].slice(0, 2) : "")).filter(Boolean).join(", ");
  return { text: `<b>${esc(o.name)}</b>, ${DAYS[d - 1].toLowerCase()}${d === now.dow ? ", bugun" : ""}\n\n${o.week[d - 1] || "Dars yo‘q."}\n\nDars kunlari: ${days || "yo‘q"}`, markup: kb([dayRow("o", i, d)]) };
}
async function roomView(env, d, p, b) {
  const free = await data(env, `free/${d}-${p}`), names = Object.keys(free).sort((x, y) => /\d/.test(x) - /\d/.test(y) || x.localeCompare(y, "en", { numeric: true })), bld = free[b] ? b : names[0];
  const list = bld ? free[bld] : [], rows = [];
  names.forEach((n, i) => { if (i % 5 === 0) rows.push([]); rows.at(-1).push({ text: `${n === bld ? "• " : ""}${n} (${free[n].length})`, callback_data: `r:${d}:${p}:${n}` }); });
  const step = [p > 1 && { text: `← ${p - 1}-juftlik`, callback_data: `r:${d}:${p - 1}:${bld}` }, p < 6 && { text: `${p + 1}-juftlik →`, callback_data: `r:${d}:${p + 1}:${bld}` }].filter(Boolean);
  return { text: `<b>Bo‘sh xonalar</b>, ${DAYS[d - 1].toLowerCase()}, ${p}-juftlik (${SLOTS[p - 1].join("–")})\n\n${bld} bino:\n${list.slice(0, 40).map(([n, e]) => `${esc(n)}: ${e} gacha`).join("\n") || "bo‘sh xona yo‘q"}\n\nHisob jadvaldan olingan, xona qulflangan bo‘lishi mumkin.`, markup: kb([...rows, step]) };
}
async function faqView(env, i, others = []) {
  const list = await data(env, "faq"), f = list[i];
  if (!f) return { text: "Bu savol yangilangan. Qaytadan yozib ko‘ring." };
  return { text: `<b>${esc(f.Q)}</b>\n\n${esc(f.A).replace(/^- /gm, "• ")}${f.L ? `\n\n<a href="${esc(f.L)}">Manba</a>, 2026-yil dekabr` : ""}`, markup: others.length ? kb(others.map((k) => [{ text: list[k].Q.slice(0, 60), callback_data: `q:${k}` }])) : null };
}
async function datesText(env, date) {
  const { dates } = await data(env, "meta"), list = dates.filter((x) => x.to >= date).map((x) => { const wait = x.from > date; return [left(wait ? x.from : x.to, date), x, wait]; }).sort((a, b) => a[0] - b[0]);
  return `<b>Yaqin muddatlar</b>\n\n${list.map(([n, x, wait]) => `${esc(x.t)}: ${x.from ? `${human(x.from)} – ${human(x.to)}` : `${human(x.to)}gacha`}\n<b>${n ? `${n} kun${wait ? "dan keyin ochiladi" : " qoldi"}` : "bugun"}</b>`).join("\n\n") || "Hozircha yo‘q."}`;
}
function settingsView(c, date) {
  const on = (v) => (v ? "✅" : "⬜️"), paused = c.pause >= date;
  return { text: `<b>Sozlamalar</b> · ${esc(c.grp)}\n\nTugmani bossangiz, yoqiladi yoki o‘chadi.${paused ? `\nEslatmalar ${human(c.pause)} oxirigacha to‘xtatilgan.` : ""}`,
    markup: kb([[{ text: `${on(c.remind)} Har darsdan oldin`, callback_data: "s:remind" }], [{ text: `${on(c.digest)} Har kuni ertalab jadval`, callback_data: "s:digest" }], [{ text: `${on(c.dates)} Kontrakt va ariza muddatlari`, callback_data: "s:dates" }], [{ text: paused ? "▶️ Eslatmalarni davom ettirish" : "⏸ 14 kunga to‘xtatish", callback_data: "s:pause" }]]) };
}

async function isAdmin(env, chat, from, senderChat) {
  if (chat.type === "private" || senderChat?.id === chat.id) return true;
  const r = await tg(env, "getChatMember", { chat_id: chat.id, user_id: from?.id });
  return ["creator", "administrator"].includes(r.result?.status);
}
const onlyAdmin = "Buni faqat guruh administratori o‘zgartira oladi.";
const askGroup = (team) => (team ? "Guruhni belgilang, masalan: <code>/guruh 25-01 IQT</code>" : "Guruhingizni yozing, masalan: <b>25-01 IQT</b>");
const chosen = (name, team) => `<b>${esc(name)}</b> tanlandi.\n\n${team ? "Har kuni ertalab soat 7:00 da shu guruhning jadvalini yozaman." : "Har darsdan 10–20 daqiqa oldin xona va o‘qituvchini yozaman."} O‘zgartirish: /sozlama`;

async function onText(env, m, now) {
  const chat = m.chat.id, team = m.chat.type !== "private", cmd = /^\/([a-z]+)(?:@\w+)?(?:\s+([\s\S]*))?$/i.exec(m.text.trim()), name = cmd?.[1].toLowerCase(), arg = (cmd ? cmd[2] || "" : m.text).trim().slice(0, 200);
  if (team && !cmd) return;
  const say = (text, markup) => send(env, chat, text, markup), show = (v) => say(v.text, v.markup);
  const me = await getChat(env, chat);

  const chooseGroup = async (q) => {
    if (!(await isAdmin(env, m.chat, m.from, m.sender_chat))) return say(onlyAdmin);
    const hits = await findGroups(env, q);
    if (!hits.length) return say(`Bunday guruh topilmadi. ${askGroup(team)}`);
    if (hits.length === 1) { await setGroup(env, chat, team, hits[0]); await say(chosen(hits[0], team)); return show(await dayView(env, hits[0], now.dow, now, team)); }
    return say(hits.length > 12 ? `${hits.length} ta guruh topildi, birinchi 12 tasi. Aniqroq yozsangiz, tezroq topiladi.` : "Qaysi biri?", kb(pick("g", hits.slice(0, 12).map((n) => [n, n]))));
  };
  const teacher = async (q) => {
    const s = squash(q), names = await data(env, "teachers"), hits = s.length < 3 ? [] : names.map((n, i) => [i, n, squash(n).indexOf(s)]).filter((x) => x[2] >= 0).sort((a, b) => a[2] - b[2]);
    if (!hits.length) return false;
    if (hits.length === 1) await show(await teacherView(env, hits[0][0], now.dow === 7 ? 1 : now.dow, now)); else await say(hits.length > 12 ? "Birinchi 12 tasi. Familiyani to‘liqroq yozing." : "Qaysi biri?", kb(pick("t", hits.slice(0, 12))));
    return true;
  };

  if (name === "start") return me ? say(`Guruhingiz: <b>${esc(me.grp)}</b>\n\n${HELP}`) : say(`Assalomu alaykum! Men TIIAME talabalari uchun norasmiy yordamchiman: dars jadvali, eslatma va savollarga javob.\n\n${askGroup(team)}`);
  if (name === "yordam" || name === "help") return say(`${HELP}\n\n<a href="${REPORT}">Xato yoki taklif yozish</a>`);
  if (name === "guruh") return arg ? chooseGroup(arg) : say(`${me ? `Hozir: <b>${esc(me.grp)}</b>. ` : ""}${askGroup(team)}`);
  if (["bugun", "ertaga", "hafta"].includes(name)) {
    let grp = me?.grp;
    if (arg) { const hits = await findGroups(env, arg); if (hits.length !== 1) return say(hits.length ? "Bir nechta guruh mos keldi, nomini to‘liqroq yozing." : "Bunday guruh topilmadi."); grp = hits[0]; }
    if (!grp) return say(askGroup(team));
    if (name === "hafta") return say((await data(env, "groups"))[grp] ? await weekText(env, grp) : "Guruhingiz hozirgi jadvalda yo‘q. /guruh bilan qayta tanlang.");
    return show(await dayView(env, grp, name === "bugun" ? now.dow : (now.dow % 7) + 1, now, team));
  }
  if (name === "xona") {
    const p = START.findIndex((s) => now.min < s + 80), today = now.dow < 7 && p >= 0;
    return show(await roomView(env, today ? now.dow : now.dow >= 6 ? 1 : now.dow + 1, today ? p + 1 : 1, arg.toUpperCase()));
  }
  if (name === "ustoz") return arg ? (await teacher(arg)) || say("Topilmadi. Familiyaning boshini yozib ko‘ring.") : say("Familiyani ham yozing, masalan: <code>/ustoz Mavlanov</code>");
  if (name === "muddat") return say(await datesText(env, now.date));
  if (name === "sozlama") return me ? show(settingsView(me, now.date)) : say(askGroup(team));
  if (name === "stop") {
    if (!(await isAdmin(env, m.chat, m.from, m.sender_chat))) return say(onlyAdmin);
    await env.DB.prepare("DELETE FROM chats WHERE chat = ?").bind(chat).run();
    return say("Ma'lumotingiz o‘chirildi, endi xabar yubormayman. Qaytish: /start");
  }
  if (cmd && name !== "savol") return team ? undefined : say(HELP);
  if (!arg) return say("Savolingizni yozing, masalan: <code>/savol stipendiya</code>");

  if (!team && /^\s*\d{2}\s*[-–]?\s*\d/.test(arg) && (await findGroups(env, arg)).length) return chooseGroup(arg);
  const hits = searchFaq(await data(env, "faq"), arg);
  if (hits.length) return show(await faqView(env, hits[0], hits.slice(1, 5)));
  if (!team && (await teacher(arg))) return;
  return say(`Javob topa olmadim. Qisqaroq yozib ko‘ring: «baho», «kontrakt», «perevod».${me ? "" : `\n\n${askGroup(team)}`}`);
}

async function onButton(env, q, now) {
  const m = q.message, [code, a, b, c] = q.data.split(":");
  let note = "", view = null;
  if (m) {
    const chat = m.chat.id, team = m.chat.type !== "private";
    if (code === "v") view = await dayView(env, a, +b, now, team);
    else if (code === "o") view = await teacherView(env, +a, +b, now);
    else if (code === "t") view = await teacherView(env, +a, now.dow === 7 ? 1 : now.dow, now);
    else if (code === "r") view = await roomView(env, +a, +b, c);
    else if (code === "q") { const f = await faqView(env, +a); await send(env, chat, f.text); }
    else if (!(await isAdmin(env, m.chat, q.from))) note = onlyAdmin;
    else if (code === "g") { if (await setGroup(env, chat, team, a)) { view = { text: chosen(a, team) }; const d = await dayView(env, a, now.dow, now, team); await send(env, chat, d.text, d.markup); } }
    else if (code === "s" && ["remind", "digest", "dates", "pause"].includes(a)) {
      const sql = a === "pause" ? "UPDATE chats SET pause = CASE WHEN pause >= ?2 THEN '' ELSE ?3 END WHERE chat = ?1 RETURNING *" : `UPDATE chats SET ${a} = 1 - ${a} WHERE chat = ?1 RETURNING *`;
      const row = await env.DB.prepare(sql).bind(...(a === "pause" ? [chat, now.date, plus(now.date, 13)] : [chat])).first();
      if (row) view = settingsView(row, now.date); else note = "Avval guruhni tanlang: /guruh";
    }
    if (view) await tg(env, "editMessageText", { ...msg(chat, view.text, view.markup), message_id: m.message_id });
  }
  await tg(env, "answerCallbackQuery", { callback_query_id: q.id, ...(note ? { text: note, show_alert: true } : {}) });
}

async function onUpdate(env, u, now) {
  if (u.callback_query) return onButton(env, u.callback_query, now);
  if (u.my_chat_member) {
    const { chat, new_chat_member: n, old_chat_member: o } = u.my_chat_member, gone = ["left", "kicked"];
    if (gone.includes(n.status)) return env.DB.prepare("DELETE FROM chats WHERE chat = ?").bind(chat.id).run();
    if (chat.type !== "private" && chat.type !== "channel" && gone.includes(o.status)) return send(env, chat.id, `Salom! Har kuni ertalab guruh jadvalini yozib turaman.\n\n${askGroup(true)}`);
    return;
  }
  const m = u.message;
  if (m?.migrate_to_chat_id) return env.DB.prepare("UPDATE OR REPLACE chats SET chat = ? WHERE chat = ?").bind(m.migrate_to_chat_id, m.chat.id).run();
  if (m?.text) return onText(env, m, now);
}

/* Navbatdagi ommaviy ish: { list: [{ chat, text }], done: belgilash so'rovi } */
async function nextJob(env, now) {
  const { date, dow, min } = now, q = (sql, ...a) => env.DB.prepare(sql).bind(...a).all().then((r) => r.results), study = dow < 7 && !isOff(date);
  const p = START.findIndex((s) => min >= s - 20 && min < s) + 1;
  if (study && p) {
    const slot = await data(env, `slot/${dow}-${p}`), key = `${date}/${p}`;
    const rows = await q("SELECT chat, grp FROM chats WHERE remind = 1 AND last_r <> ?1 AND pause < ?2 AND grp IN (SELECT value FROM json_each(?3)) LIMIT ?4", key, date, JSON.stringify(Object.keys(slot)), PER_RUN);
    if (rows.length) return { col: "last_r", val: key, list: rows.map((r) => ({ chat: r.chat, text: `🔔 <b>${SLOTS[p - 1][0]}</b> · ${slot[r.grp]}` })) };
  }
  if (study && min >= 420 && min < 600) {
    const day = await data(env, `day/${dow}`);
    const rows = await q("SELECT chat, grp FROM chats WHERE digest = 1 AND last_d <> ?1 AND pause < ?1 AND grp IN (SELECT value FROM json_each(?2)) LIMIT ?3", date, JSON.stringify(Object.keys(day)), PER_RUN);
    if (rows.length) return { col: "last_d", val: date, list: rows.map((r) => ({ chat: r.chat, text: `<b>${DAYS[dow - 1]}, ${human(date)}</b> · ${esc(r.grp)}\n\n${day[r.grp]}` })) };
  }
  if (min >= 540 && min < 960) {
    const { dates } = await data(env, "meta");
    const due = dates.flatMap((x) => [x.from > date ? [left(x.from, date), `${x.t} ochiladi: ${human(x.from)} – ${human(x.to)}`] : null, [left(x.to, date), `${x.t}: ${x.from ? "oxirgi kun" : "muddat"} ${human(x.to)}`]]).filter((x) => x && (x[0] === 3 || x[0] === 1));
    if (due.length) {
      const rows = await q("SELECT chat FROM chats WHERE dates = 1 AND last_m <> ?1 AND pause < ?1 LIMIT ?2", date, PER_RUN);
      if (rows.length) { const text = due.map(([n, t]) => `⏳ <b>${n === 1 ? "Ertaga" : "3 kundan keyin"}</b>\n${esc(t)}`).join("\n\n"); return { col: "last_m", val: date, list: rows.map((r) => ({ chat: r.chat, text })) }; }
    }
  }
  if (min >= 450) {
    const groups = await data(env, "groups");
    const rows = await q("SELECT c.chat, c.grp, j.value AS hash FROM chats c JOIN json_each(?1) j ON j.key = c.grp WHERE c.hash <> j.value AND (c.remind = 1 OR c.digest = 1) AND c.pause < ?2 LIMIT ?3", JSON.stringify(Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v[1]]))), date, PER_RUN);
    if (rows.length) return { list: await Promise.all(rows.map(async (r) => {
      const { add, del } = await data(env, `g/${groups[r.grp][0]}`), part = (t, l) => (l.length ? `\n\n<b>${t}</b>\n${l.slice(0, 15).map((x) => `• ${x}`).join("\n")}` : "");
      return { chat: r.chat, hash: r.hash, text: `🔄 <b>Jadval o‘zgardi</b> · ${esc(r.grp)}${part("Yangi", add)}${part("Olib tashlandi", del)}\n\nTo‘liq: /hafta` };
    })) };
  }
  return null;
}
async function broadcast(env, now) {
  const job = await nextJob(env, now);
  if (!job) return 0;
  const res = await Promise.all(job.list.map((x) => tg(env, "sendMessage", msg(x.chat, x.text)).catch(() => ({ ok: false }))));
  const sent = [], dead = [], moved = [];
  res.forEach((r, i) => {
    const chat = job.list[i].chat;
    if (r.ok) sent.push(job.list[i]);
    else if (r.parameters?.migrate_to_chat_id) moved.push([r.parameters.migrate_to_chat_id, chat]);
    else if (r.error_code === 403 || (r.error_code === 400 && /chat not found|deactivated/i.test(r.description || ""))) dead.push(chat);
    else if (r.error_code === 400) { console.error("400", r.description); sent.push(job.list[i]); }
  });
  const sql = [];
  if (sent.length) sql.push(job.col
    ? env.DB.prepare(`UPDATE chats SET ${job.col} = ?1 WHERE chat IN (SELECT value FROM json_each(?2))`).bind(job.val, JSON.stringify(sent.map((x) => x.chat)))
    : env.DB.prepare("UPDATE chats SET hash = (SELECT json_extract(value, '$[1]') FROM json_each(?1) WHERE json_extract(value, '$[0]') = chat) WHERE chat IN (SELECT json_extract(value, '$[0]') FROM json_each(?1))").bind(JSON.stringify(sent.map((x) => [x.chat, x.hash]))));
  if (dead.length) sql.push(env.DB.prepare("DELETE FROM chats WHERE chat IN (SELECT value FROM json_each(?))").bind(JSON.stringify(dead)));
  moved.forEach(([to, from]) => sql.push(env.DB.prepare("UPDATE OR REPLACE chats SET chat = ? WHERE chat = ?").bind(to, from)));
  if (sql.length) await env.DB.batch(sql);
  return sent.length;
}

/* Webhook siri tokendan hisoblanadi: alohida saqlash shart emas (deploy.mjs ham shunday hisoblaydi) */
async function hookSecret(token) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${token}:hook`));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export default {
  async fetch(req, env, ctx) {
    if (req.method !== "POST" || new URL(req.url).pathname !== "/hook") return new Response("TIIAME Student Hub bot");
    if (!env.BOT_TOKEN || req.headers.get("x-telegram-bot-api-secret-token") !== (await hookSecret(env.BOT_TOKEN))) return new Response("", { status: 403 });
    const u = await req.json().catch(() => null);
    if (u) ctx.waitUntil(onUpdate(env, u, clock(Date.now())).catch((e) => console.error(e.stack || e)));
    return new Response("ok");
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(broadcast(env, clock(ev.scheduledTime)).catch((e) => console.error(e.stack || e))); }
};
