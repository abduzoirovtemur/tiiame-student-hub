# TIIAME Student Hub

Statik sayt: `index.html` turgan papkani HTTPS hostingga yuklash kifoya. `index.html`, `sw.js`, `timetable.js`, `manifest.webmanifest` va `icons/` bitta papkada tursin.

## GitHub Pages va avtomatik jadval
1. Fayllarni repozitoriyga yuklang, yashirin `.github` papkasi ham kerak.
2. Settings → Pages → Deploy from a branch → `main`, `/ (root)`.
3. Actions → «Dars jadvalini yangilash» → Run workflow: birinchi marta qo‘lda sinang. Keyin har kecha 03:17 da o‘zi ishlaydi.

Qo‘lda yangilash (Node 18+): `node scripts/fetch-timetable.mjs`

## Har o‘quv yili yangilanadigan joylar
- `index.html` → `DATES`: kontrakt va ariza muddatlari.
- `index.html` → `FAQS`: summalar va muddatlar.

`tailwind.css` faqat dizayn o‘zgarganda kerak, buyruq fayl boshida.
