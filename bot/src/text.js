export const SLOTS = [["8:00", "9:20"], ["9:30", "10:50"], ["11:00", "12:20"], ["13:00", "14:20"], ["14:30", "15:50"], ["16:00", "17:20"]];
export const DAYS = ["Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba", "Yakshanba"];
export const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
export const START = [480, 570, 660, 780, 870, 960];
export const esc = (v) => String(v ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
export const human = (iso) => `${+iso.slice(8, 10)}-${MONTHS[+iso.slice(5, 7) - 1]}`;

const CYR = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "x", ц: "ts", ч: "ch", ш: "sh", щ: "sh", ъ: "", ы: "i", ь: "", э: "e", ю: "yu", я: "ya", ў: "o", қ: "q", ғ: "g", ҳ: "h" };
/* Apostrofsiz, lotincha, bitta bo'shliqli matn; boshida va oxirida bo'shliq bor */
export function normalize(text) {
  let out = " ";
  for (const c of String(text).toLowerCase()) {
    if ("'‘’ʻʼ`´".includes(c)) continue;
    const t = CYR[c] ?? (/[a-z0-9]/.test(c) ? c : " ");
    if (t !== " " || !out.endsWith(" ")) out += t;
  }
  return out.endsWith(" ") ? out : `${out} `;
}
export const squash = (t) => normalize(t).replace(/ /g, "");

const STOP = new Set("va bilan uchun qanday qanaqa qachon qachongacha nima qayerda men mening bu shu qancha kerak mumkin bor bormi esa ham edi bolsa boladi boladimi boladi bolmaydi qilsam qilsa qilaman qilish menga".split(" "));
const stem = (t) => { const x = t.replace(/(?:lar)?(?:ning|dan|ni|ga|da|mi|si|im|i)$/, ""); return x.length >= 4 ? x : t; };
const near = (t) => (t.length > 6 ? t.slice(0, Math.max(4, t.length - 3)) : t);
/* list: [{ q, k, a }] normallashgan. Kam uchraydigan so'z og'irroq; so'zlarning kamida yarmi topilishi va bittasi savolda uchrashi shart */
export function searchFaq(list, query) {
  const all = normalize(query).trim().split(" ").filter(Boolean), words = all.filter((t) => !STOP.has(t)), tokens = [...new Set(words.length ? words : all)].slice(0, 8);
  if (!tokens.length) return [];
  const score = new Float64Array(list.length), found = new Uint8Array(list.length), title = new Uint8Array(list.length);
  for (const t of tokens) {
    for (const [relax, w] of [[t, 1], [stem(t), .9], [near(t), .6]]) {
      const n = relax.length <= 3 ? ` ${relax}${relax === t ? " " : ""}` : relax, hit = [];
      list.forEach((x, i) => { const s = x.q.includes(n) ? 4 : x.k.includes(n) ? 3 : x.a.includes(n) ? 1 : 0; if (s) hit.push([i, s]); });
      if (!hit.some((h) => h[1] > 1) && relax !== near(t)) continue;
      const idf = Math.log(1 + list.length / (hit.length || 1));
      hit.forEach(([i, s]) => { score[i] += s * w * idf; found[i]++; if (s > 1) title[i] = 1; });
      break;
    }
  }
  return list.map((_, i) => i).filter((i) => title[i] && found[i] >= tokens.length / 2).sort((a, b) => score[b] * found[b] - score[a] * found[a] || a - b);
}
