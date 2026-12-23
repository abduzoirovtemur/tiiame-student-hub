# TIIAME Student Hub

Statik sayt: `index.html` turgan papkani HTTPS hostingga yuklash kifoya. `index.html`, `sw.js`, `timetable.js`, `manifest.webmanifest` va `icons/` bitta papkada tursin.

## GitHub Pages va avtomatik jadval
1. Fayllarni repozitoriyga yuklang, yashirin `.github` papkasi ham kerak.
2. Settings → Pages → Deploy from a branch → `main`, `/ (root)`.
3. Actions → «Dars jadvalini yangilash» → Run workflow: birinchi marta qo‘lda sinang. Keyin har kecha 03:17 da o‘zi ishlaydi. 2026-yil 23-dekabrdagi sinovda GitHub serverlari Edupage’ga ulana olmadi: Actions’da «ulanib bo‘lmadi» ogohlantirishi chiqsa, pastdagi buyruqni kompyuterda ishlatib, `timetable.js`ni yuklang.

Qo‘lda yangilash (Node 18+): `node scripts/fetch-timetable.mjs`

## Har o‘quv yili yangilanadigan joylar
- `index.html` → `DATES`: kontrakt va ariza muddatlari.
- `index.html` → `FAQS`: summalar va muddatlar.

`tailwind.css` faqat dizayn o‘zgarganda kerak, buyruq fayl boshida.

## Telegram bot (`bot/`)
Cloudflare Workers’da ishlaydi, jadval va savol-javobni shu repozitoriydan oladi. `Telegram botni joylash` workflow’i hammasini o‘zi qiladi: baza, joylash, webhook, buyruqlar.

Settings → Secrets and variables → Actions bo‘limiga uchta maxfiy qiymat qo‘shiladi:
- `BOT_TOKEN`: @BotFather bergan token;
- `CLOUDFLARE_ACCOUNT_ID`: Cloudflare → Workers & Pages sahifasida;
- `CLOUDFLARE_API_TOKEN`: ruxsatlari «Workers Scripts: Edit» va «D1: Edit».

Keyin Actions → «Telegram botni joylash» → Run workflow. Jadval yangilansa, bot ham o‘zi yangilanadi.

Lokal sinov: `cd bot && npm install && npm run build && npm test`

Bot chat ID, guruh va eslatma sozlamasini saqlaydi; `/stop` ularni o‘chiradi.
