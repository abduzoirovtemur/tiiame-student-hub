/* GitHub Actions ichida ishlaydi: bazani ochadi, botni joylaydi, Telegram'ga ulaydi.
   Kerakli maxfiy qiymatlar: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, BOT_TOKEN */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const { CLOUDFLARE_API_TOKEN: CF, CLOUDFLARE_ACCOUNT_ID: ACC, BOT_TOKEN: BOT, SITE_URL = "" } = process.env;
const NAME = "tiiame-student-hub-bot", DB = "tiiame-student-hub", TG = process.env.TG_API || "https://api.telegram.org", CFAPI = process.env.CF_API || "https://api.cloudflare.com/client/v4";
const fail = (t) => { console.error(`::error::${t}`); process.exit(1); };
const wr = (args, input) => execFileSync("npx", ["wrangler", ...args], { input, stdio: [input ? "pipe" : "ignore", "inherit", "inherit"] });

async function cf(path, method = "GET", body) {
  const r = await fetch(`${CFAPI}/accounts/${ACC}${path}`, { method, headers: { authorization: `Bearer ${CF}`, "content-type": "application/json" }, body: body && JSON.stringify(body) });
  const x = await r.json().catch(() => ({}));
  return { ok: r.ok && x.success, status: r.status, result: x.result, err: (x.errors || []).map((e) => e.message).join("; ") };
}
async function tg(method, body = {}) {
  const x = await fetch(`${TG}/bot${BOT}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
  if (!x.ok) fail(`Telegram ${method}: ${x.description}`);
  return x.result;
}

const me = await tg("getMe").catch((e) => fail(`Telegram javob bermadi: ${e.message}`));

const list = await cf(`/d1/database?name=${DB}`);
if (!list.ok) fail(`Cloudflare tokeni D1 ga kira olmadi (${list.status} ${list.err}). Tokenda «D1: Edit» ruxsati va to'g'ri Account ID bo'lsin.`);
let db = list.result.find((x) => x.name === DB);
if (!db) { const r = await cf("/d1/database", "POST", { name: DB }); if (!r.ok) fail(`Baza ochilmadi: ${r.err}`); db = r.result; }
writeFileSync("wrangler.toml", readFileSync("wrangler.toml", "utf8").replace(/database_id = "[^"]*"/, `database_id = "${db.uuid}"`));

let sub = await cf("/workers/subdomain");
if (!sub.ok || !sub.result?.subdomain) {
  sub = await cf("/workers/subdomain", "PUT", { subdomain: `tsh-${createHash("sha256").update(ACC).digest("hex").slice(0, 10)}` });
  if (!sub.ok) fail(`workers.dev manzili ochilmadi (${sub.err}). Cloudflare'da «Workers & Pages» bo'limini bir marta oching va qayta ishga tushiring.`);
}

const alive = SITE_URL && (await fetch(SITE_URL).then((r) => r.ok).catch(() => false));
wr(["d1", "execute", DB, "--remote", "--yes", "--file", "schema.sql"]);
wr(["deploy", "--var", `SITE:${alive ? SITE_URL : ""}`]);
wr(["secret", "put", "BOT_TOKEN", "--name", NAME], BOT);

const url = `https://${NAME}.${sub.result.subdomain}.workers.dev/hook`;
/* Yangi workers.dev manzili DNS'da darhol paydo bo'lmasligi mumkin */
for (let i = 0; i < 12 && !process.env.TG_API; i++) { if (await fetch(url).then((r) => r.ok).catch(() => false)) break; await new Promise((r) => setTimeout(r, 10000)); }
await tg("setWebhook", { url, secret_token: createHash("sha256").update(`${BOT}:hook`).digest("hex"), allowed_updates: ["message", "callback_query", "my_chat_member"], max_connections: 20 });
const own = [["bugun", "Bugungi darslar"], ["ertaga", "Ertangi darslar"], ["hafta", "Haftalik jadval"], ["xona", "Hozir bo‘sh xonalar"], ["ustoz", "O‘qituvchi jadvali"], ["muddat", "Kontrakt va ariza muddatlari"], ["guruh", "Guruhni tanlash"], ["sozlama", "Eslatmalar"], ["yordam", "Yordam"], ["stop", "Ma'lumotimni o‘chirish"]].map(([command, description]) => ({ command, description }));
await tg("setMyCommands", { commands: own });
await tg("setMyDescription", { description: "TIIAME talabalari uchun norasmiy yordamchi: dars jadvali, darsdan oldin eslatma, bo‘sh xona, savol-javob." });
await tg("setMyShortDescription", { short_description: "TIIAME dars jadvali, eslatma va savol-javob. Norasmiy." });
await tg("setChatMenuButton", { menu_button: alive ? { type: "web_app", text: "Ilova", web_app: { url: SITE_URL } } : { type: "commands" } });
console.log(`::notice::Bot ishga tushdi: https://t.me/${me.username}${alive ? "" : " (sayt hali yoqilmagan, «Ilova» tugmasi qo'yilmadi)"}`);
