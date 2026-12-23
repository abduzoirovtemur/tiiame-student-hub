package uz.studenthub.app;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.List;
import java.util.TimeZone;

/* Jadval va eslatma vaqtlari hisobi. Android'ga bog'liq emas, oddiy JVM'da sinaladi. Vaqt doim UTC+5 */
public class Plan {
  static final int[][] SLOTS = { { 480, 560 }, { 570, 650 }, { 660, 740 }, { 780, 860 }, { 870, 950 }, { 960, 1040 } };
  static final String[] DAYS = { "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba", "Yakshanba" };
  static final String HOLIDAYS = " 01-01 03-08 03-21 05-09 09-01 10-01 12-08 ";
  static final long MIN = 60000L, DAY = 86400000L, TZ = 5 * 3600000L;

  static class Lesson { int d, p, w; String s, t, r, o; }
  static class Due { long day; String text; }
  static class Note {
    final long at, until; final String title, text; final boolean lesson;
    Note(long at, long until, String title, String text, boolean lesson) { this.at = at; this.until = until; this.title = title; this.text = text; this.lesson = lesson; }
  }

  final List<Lesson> lessons = new ArrayList<Lesson>();
  final List<Due> dues = new ArrayList<Due>();
  String group = "";
  boolean lessonOn, datesOn;
  int mins = 15;
  long pause = -1;

  /* Qatorlar: G guruh | S yoqilgan, daqiqa, muddatlar, to'xtatish | L dars | D muddat; maydonlar orasida tab */
  static Plan parse(String raw) {
    Plan x = new Plan();
    for (String line : (raw == null ? "" : raw).split("\n")) {
      String[] f = line.split("\t", -1);
      try {
        if (f[0].equals("G")) x.group = f[1];
        else if (f[0].equals("S")) {
          x.lessonOn = f[1].equals("1");
          x.mins = Integer.parseInt(f[2]);
          x.datesOn = f[3].equals("1");
          x.pause = f[4].isEmpty() ? -1 : epochDay(f[4]);
        } else if (f[0].equals("L")) {
          Lesson l = new Lesson();
          l.d = Integer.parseInt(f[1]); l.p = Integer.parseInt(f[2]); l.w = Integer.parseInt(f[3]);
          l.s = f[4]; l.t = f[5]; l.r = f[6]; l.o = f[7];
          if (l.d >= 1 && l.d <= 6 && l.p >= 1 && l.p <= 6) x.lessons.add(l);
        } else if (f[0].equals("D")) {
          Due d = new Due();
          d.day = epochDay(f[1]); d.text = f[2];
          x.dues.add(d);
        }
      } catch (RuntimeException e) { /* buzuq qator tashlab ketiladi */ }
    }
    return x;
  }

  static long epochDay(String iso) {
    Calendar c = new GregorianCalendar(TimeZone.getTimeZone("UTC"));
    c.clear();
    c.set(Integer.parseInt(iso.substring(0, 4)), Integer.parseInt(iso.substring(5, 7)) - 1, Integer.parseInt(iso.substring(8, 10)));
    return c.getTimeInMillis() / DAY;
  }
  static long dayOf(long ms) { return (ms + TZ) / DAY; }
  static int dow(long day) { return (int) ((day + 3) % 7) + 1; }
  static long at(long day, int min) { return day * DAY - TZ + min * MIN; }
  static String hm(int min) { return (min / 60) + ":" + (min % 60 < 10 ? "0" : "") + (min % 60); }

  boolean off(long day) {
    if (day <= pause) return true;
    Calendar c = new GregorianCalendar(TimeZone.getTimeZone("UTC"));
    c.setTimeInMillis(day * DAY);
    int m = c.get(Calendar.MONTH) + 1, d = c.get(Calendar.DAY_OF_MONTH);
    return HOLIDAYS.contains(" " + (m < 10 ? "0" : "") + m + "-" + (d < 10 ? "0" : "") + d + " ");
  }

  List<Lesson> slot(long day, int p) {
    List<Lesson> out = new ArrayList<Lesson>();
    if (!off(day)) for (Lesson l : lessons) if (l.d == dow(day) && l.p == p) out.add(l);
    return out;
  }
  static String names(List<Lesson> list) {
    StringBuilder b = new StringBuilder();
    for (Lesson l : list) b.append(b.length() > 0 ? " / " : "").append(l.s).append(l.w == 1 ? " (A hafta)" : l.w == 2 ? " (B hafta)" : "");
    return b.toString();
  }
  static String places(List<Lesson> list) {
    StringBuilder b = new StringBuilder();
    for (Lesson l : list) if (!l.r.isEmpty()) b.append(b.length() > 0 ? " / " : "").append(l.r);
    return b.toString();
  }

  /* (from; to] oralig'idagi eslatmalar, vaqt tartibida */
  List<Note> notes(long from, long to) {
    List<Note> out = new ArrayList<Note>();
    for (long day = dayOf(from); day <= dayOf(to); day++) {
      if (datesOn) for (Due d : dues) {
        long left = d.day - day, t = at(day, 540);
        if ((left == 3 || left == 1) && t > from && t <= to) out.add(new Note(t, at(day + 1, 0), left == 1 ? "Ertaga" : "3 kundan keyin", d.text, false));
      }
      if (lessonOn) for (int p = 1; p <= 6; p++) {
        List<Lesson> list = slot(day, p);
        long start = at(day, SLOTS[p - 1][0]), t = start - mins * MIN;
        if (list.isEmpty() || t <= from || t > to) continue;
        String place = places(list), who = list.size() == 1 ? list.get(0).o : "";
        out.add(new Note(t, start + 10 * MIN, hm(SLOTS[p - 1][0]) + (place.isEmpty() ? "" : " · " + place), names(list) + (who.isEmpty() ? "" : "\n" + who), true));
      }
    }
    java.util.Collections.sort(out, new java.util.Comparator<Note>() { public int compare(Note a, Note b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; } });
    return out;
  }
  long nextNote(long now) {
    for (int k = 0; k < 40; k++) {
      List<Note> n = notes(now + k * 7 * DAY, now + (k + 1) * 7 * DAY);
      if (!n.isEmpty()) return n.get(0).at;
    }
    return -1;
  }

  /* Vidjet: {yuqori yozuv, fan, joy va vaqt, keyingisi} */
  String[] widget(long now) {
    if (group.isEmpty() && lessons.isEmpty()) return new String[] { "Student Hub", "Guruhingizni tanlang", "Ilovani ochish uchun bosing", "" };
    String[] first = null;
    long today = dayOf(now);
    for (long day = today; day < today + 60; day++) for (int p = 1; p <= 6; p++) {
      long a = at(day, SLOTS[p - 1][0]), b = at(day, SLOTS[p - 1][1]);
      List<Lesson> list = slot(day, p);
      if (list.isEmpty() || b <= now) continue;
      String when = day == today ? "" : day == today + 1 ? "Ertaga " : day < today + 7 ? DAYS[dow(day) - 1] + " " : (day - today) + " kundan keyin ";
      String place = places(list), time = hm(SLOTS[p - 1][0]) + "–" + hm(SLOTS[p - 1][1]);
      if (first == null) first = new String[] { a <= now ? "Hozir, " + hm(SLOTS[p - 1][1]) + " gacha" : (when.isEmpty() ? "Keyingi dars" : when.trim()), names(list), (place.isEmpty() ? "" : place + " · ") + time, "" };
      else {
        first[3] = "Keyin: " + when + hm(SLOTS[p - 1][0]) + " " + names(list) + (place.isEmpty() ? "" : ", " + place);
        return first;
      }
    }
    return first != null ? first : new String[] { group, "Yaqin kunlarda dars yo‘q", "", "" };
  }
  /* Vidjet matni o'zgaradigan keyingi vaqt */
  long nextEdge(long now) {
    long today = dayOf(now);
    for (int[] s : SLOTS) for (int m : s) if (at(today, m) > now) return at(today, m);
    return at(today + 1, 0);
  }
}
