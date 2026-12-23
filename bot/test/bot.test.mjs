/* Haqiqiy workerd + lokal D1, Telegram o'rnida soxta server. Ishlatish: npm install && npm run build && npm test */
import { createServer } from "node:http";
import { spawn, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";

const TOKEN = "1:TEST", DIR = mkdtempSync(`${tmpdir()}/bot-`), PORT = 8799, TGP = 8798, calls = [];
let reply = {}, bad = 0;
const ok = (n, c, x = "") => { if (!c) bad++; console.log(c ? "OK  " : "XATO", n, c ? "" : x); };
const server = createServer((q, s) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { const m = q.url.split("/").pop(), body = JSON.parse(b || "{}"); calls.push([m, body]); s.setHeader("content-type", "application/json"); s.end(JSON.stringify(reply[body.chat_id] || (m === "getChatMember" ? { ok: true, result: { status: body.user_id === 7 ? "administrator" : "member" } } : { ok: true, result: {} }))); }); }).listen(TGP);
const wr = (...a) => execFileSync("npx", ["wrangler", ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
wr("d1", "execute", "tiiame-student-hub", "--local", "--persist-to", DIR, "--file", "schema.sql");
const dev = spawn("npx", ["wrangler", "dev", "--local", "--port", PORT, "--persist-to", DIR, "--var", `BOT_TOKEN:${TOKEN}`, "--var", `TG_API:http://127.0.0.1:${TGP}`, "--var", "SITE:https://site.test/"], { detached: true, stdio: ["ignore", "pipe", "pipe"] });
let log = ""; dev.stdout.on("data", (d) => (log += d)); dev.stderr.on("data", (d) => (log += d));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), U = `http://127.0.0.1:${PORT}`;
for (let i = 0; i < 60; i++) { if (await fetch(U).then((r) => r.ok).catch(() => false)) break; await sleep(500); }
const secret = createHash("sha256").update(`${TOKEN}:hook`).digest("hex");
const push = async (u, key = secret) => { calls.length = 0; const r = await fetch(`${U}/hook`, { method: "POST", headers: { "x-telegram-bot-api-secret-token": key }, body: JSON.stringify(u) }); let n = -1; for (let i = 0; i < 40 && (n !== calls.length || i < 3); i++) { n = calls.length; await sleep(60); } return r.status; };
const say = (text, chat = 5, type = "private", from = 7) => push({ message: { chat: { id: chat, type }, from: { id: from }, text } });
const btn = (data, chat = 5, type = "private", from = 7) => push({ callback_query: { id: "1", data, from: { id: from }, message: { message_id: 9, chat: { id: chat, type } } } });
const cron = async (iso) => { calls.length = 0; await fetch(`${U}/cdn-cgi/handler/scheduled?cron=*&time=${Date.parse(`${iso}+05:00`)}`); await sleep(500); return calls.filter((c) => c[0] === "sendMessage").map((c) => c[1]); };
const text = () => calls.map((c) => c[1].text || "").join("\n§\n");
const sql = (q) => JSON.parse(wr("d1", "execute", "tiiame-student-hub", "--local", "--persist-to", DIR, "--json", "--command", q))[0].results;

try {
  ok("siri noto'g'ri: 403", (await push({ message: {} }, "x")) === 403 && !calls.length);
  await say("/start"); ok("start", /Assalomu/.test(text()) && /25-01 IQT/.test(text()), text());
  await say("25-01"); ok("tanlov tugmalari", calls[0][1].reply_markup?.inline_keyboard.flat().length > 4, text());
  await say("25-01 gtinsf"); ok("guruh tanlandi", /25-01 GTINSF<\/b> tanlandi/.test(text()) && calls.length === 2, text());
  ok("mini app tugmasi", calls[1][1].reply_markup.inline_keyboard[1][0].web_app.url === "https://site.test/?g=25-01%20GTINSF");
  await say("/bugun"); ok("bugun", /25-01 GTINSF/.test(text()), text());
  await btn("v:25-01 GTINSF:3"); ok("kun tugmasi", calls[0][0] === "editMessageText" && /Falsafa/.test(text()) && /G-102/.test(text()), text());
  await say("/hafta"); ok("hafta", /DUSHANBA/.test(text()) && /SHANBA/.test(text()), text().slice(0, 300));
  await say("/hafta 26-20 SI"); ok("boshqa guruh", calls.length > 0, text());
  await say("/xona"); ok("xona", /Bo‘sh xonalar/.test(text()), text()); await btn("r:3:4:B"); ok("xona tugmasi", /B bino/.test(text()) && /4-juftlik/.test(text()), text());
  await say("/ustoz Akilova"); ok("ustoz", /Akilova U/.test(text()) || calls[0][1].reply_markup, text());
  await say("stipendiya qachon tushadi"); ok("savol", /stipendiya/i.test(text()) && calls[0][1].reply_markup.inline_keyboard.length > 1, text().slice(0, 300)); console.log("     ", calls[0][1].text.split("\n")[0]);
  for (const s of ["перевод январь", "wifi bormi", "GPA ni qanday ko'tarsam bo'ladi", "kontraktni qachongacha to'lash kerak", "25% nb"]) { await say(s); ok(`savol: ${s}`, !/topa olmadim/.test(text()) && calls.length === 1, text().slice(0, 200)); console.log("     ", calls[0]?.[1].text.split("\n")[0]); }
  await say("qwertyzx"); ok("topilmasa", /topa olmadim/.test(text()), text());
  await say("<b>&"); ok("buzuq matn", calls.length === 1, text());
  await say("/muddat"); ok("muddat", /Kontrakt/.test(text()), text());
  await say("/sozlama"); await btn("s:digest"); ok("sozlama", /✅ Har kuni/.test(JSON.stringify(calls)), JSON.stringify(calls)); await btn("s:digest");
  await btn("s:chat = 0 --"); ok("begona buyruq o'tmaydi", calls.length === 1 && calls[0][0] === "answerCallbackQuery");

  await say("salom", -100, "supergroup"); ok("guruh chatida jim", !calls.length);
  await say("/guruh 25-01 IQT", -100, "supergroup", 8); ok("oddiy a'zo o'zgartira olmaydi", /administratori/.test(text()), text());
  await say("/guruh@x_bot 25-01 IQT", -100, "supergroup", 7); ok("admin o'zgartiradi", /25-01 IQT<\/b> tanlandi/.test(text()) && !/web_app/.test(JSON.stringify(calls)), text());

  let s = await cron("2026-12-23T12:39:00"); ok("erta: jim", !s.length, JSON.stringify(s));
  s = await cron("2026-12-23T12:41:00"); ok("dars eslatmasi", s.length === 1 && s[0].chat_id === 5 && /13:00/.test(s[0].text) && /Falsafa/.test(s[0].text), JSON.stringify(s)); console.log("     ", JSON.stringify(s[0]?.text));
  s = await cron("2026-12-23T12:42:00"); ok("takrorlanmaydi", !s.length, JSON.stringify(s));
  s = await cron("2026-12-24T07:00:00"); ok("tongda faqat guruh chatiga", s.length === 1 && s[0].chat_id === -100, JSON.stringify(s));
  await cron("2026-12-29T09:01:00"); s = await cron("2026-12-29T09:02:00"); ok("muddat 3 kun oldin", s.length === 2 && /3 kundan keyin/.test(s[0].text) && /50 foizi/.test(s[0].text), JSON.stringify(s));
  s = await cron("2027-03-08T07:45:00"); ok("bayramda jim", !s.length, JSON.stringify(s));
  await btn("s:pause"); ok("pauza", /to‘xtatilgan/.test(text()), text());
  s = await cron(new Date(Date.now() + 5 * 36e5 + 7 * 864e5).toISOString().slice(0, 10) + "T12:45:00"); ok("pauzada jim", !s.some((x) => x.chat_id === 5), JSON.stringify(s)); await btn("s:pause");

  sql("UPDATE chats SET hash = 'eski' WHERE chat = 5"); s = await cron("2026-12-24T12:00:00"); ok("jadval o'zgardi", s.length === 1 && /Jadval o‘zgardi/.test(s[0].text), JSON.stringify(s)); s = await cron("2026-12-24T12:01:00"); ok("bir marta aytadi", !s.length);
  const many = Array.from({ length: 95 }, (_, i) => `(${1000 + i},0,'25-01 GTINSF','${JSON.parse(readFileSync("data/groups.json"))["25-01 GTINSF"][1]}')`).join(",");
  sql(`INSERT INTO chats (chat,team,grp,hash) VALUES ${many}`); reply = { 1001: { ok: false, error_code: 403, description: "bot was blocked" }, 1002: { ok: false, error_code: 429, description: "Too Many Requests" } };
  const got = []; for (const m of [40, 41, 42, 43]) got.push(...(await cron(`2026-12-30T12:${m}:00`)).map((x) => x.chat_id));
  const once = got.filter((x) => x !== 1002); ok("96 kishiga bo'lib yuborish", new Set(got).size === 96 && once.length === new Set(once).size, `${got.length}/${new Set(got).size}`); ok("429 qayta uriniladi", got.filter((x) => x === 1002).length > 1);
  ok("bloklagan o'chiriladi", sql("SELECT count(*) n FROM chats WHERE chat = 1001")[0].n === 0);
  await push({ message: { chat: { id: -100, type: "group" }, migrate_to_chat_id: -200 } }); ok("supergroup'ga ko'chdi", sql("SELECT grp FROM chats WHERE chat = -200")[0]?.grp === "25-01 IQT");
  await push({ my_chat_member: { chat: { id: -200, type: "supergroup" }, old_chat_member: { status: "member" }, new_chat_member: { status: "kicked" } } }); ok("chiqarilsa o'chadi", !sql("SELECT 1 FROM chats WHERE chat = -200").length);
  await say("/stop"); ok("stop", !sql("SELECT 1 FROM chats WHERE chat = 5").length && /o‘chirildi/.test(text()));
  ok("ichki xato yo'q", !/\[ERROR\]|worker\.js:\d+/.test(log), log.slice(-1500));
} finally { try { process.kill(-dev.pid); } catch {} server.close(); }
console.log(bad ? `XATOLAR ${bad}` : "HAMMASI OK");
process.exit(bad ? 1 : 0);
