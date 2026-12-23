package uz.studenthub.app;
import java.util.*;
/* java -cp ... uz.studenthub.app.PlanTest */
public class PlanTest {
  static int bad;
  static void ok(String n, boolean c, Object x) { if (!c) bad++; System.out.println((c ? "OK   " : "XATO ") + n + " " + x); }
  static long t(String iso, int h, int m) { return Plan.at(Plan.epochDay(iso), h * 60 + m); }
  public static void main(String[] a) {
    String L = "L\t3\t4\t0\tFalsafa\tM\tG-102\tAkilova U\nL\t3\t5\t1\tKelajak soati\tX\tB-4\tBotirova X\nL\t1\t4\t0\tMexanika\tL\tB-320\tMavlanov T\nL\t1\t4\t2\tFizika\tL\tB-1\t\nbuzuq\tx\nL\t9\t9\t9\n";
    String D = "D\t2027-01-01\tKontrakt 50%\nD\t2027-01-10\tPerevod ochiladi\n";
    Plan p = Plan.parse("G\t25-01 X\nS\t1\t15\t1\t\n" + L + D);
    ok("parse", p.lessons.size() == 4 && p.dues.size() == 2, p.lessons.size());
    ok("hafta kuni", Plan.dow(Plan.epochDay("2026-12-23")) == 3 && Plan.dow(Plan.epochDay("2026-12-27")) == 7, "");
    ok("keyingi eslatma", p.nextNote(t("2026-12-23", 12, 0)) == t("2026-12-23", 12, 45), "");
    List<Plan.Note> n = p.notes(t("2026-12-23", 12, 44), t("2026-12-23", 12, 45));
    ok("matn", n.size() == 1 && n.get(0).title.equals("13:00 · G-102") && n.get(0).text.equals("Falsafa\nAkilova U"), n.get(0).title + " | " + n.get(0).text);
    ok("takrorlanmaydi", p.notes(t("2026-12-23", 12, 45), t("2026-12-23", 13, 0)).isEmpty(), "");
    ok("A hafta", p.notes(t("2026-12-23", 14, 0), t("2026-12-23", 15, 0)).get(0).text.startsWith("Kelajak soati (A hafta)"), "");
    ok("ikki dars bitta xabar", p.notes(t("2026-12-28", 12, 0), t("2026-12-28", 13, 0)).size() == 1 && p.notes(t("2026-12-28", 12, 0), t("2026-12-28", 13, 0)).get(0).text.equals("Mexanika / Fizika (B hafta)"), "");
    n = p.notes(t("2026-12-29", 0, 0), t("2026-12-31", 23, 0));
    ok("muddat 3 va 1 kun", n.get(0).text.equals("Kontrakt 50%") && n.get(0).at == t("2026-12-29", 9, 0) && n.get(n.size() - 1).title.equals("Ertaga") && n.get(n.size() - 1).at == t("2026-12-31", 9, 0), n.size());
    Plan h = Plan.parse("G\tX\nS\t1\t15\t0\t2027-01-20\n" + L);
    ok("ta'til", h.nextNote(t("2026-12-24", 0, 0)) == t("2027-01-25", 12, 45), "");
    Plan b = Plan.parse("G\tX\nS\t1\t15\t0\t\nL\t1\t1\t0\tF\tM\tR\t\n");
    ok("8-mart o'tkaziladi", b.nextNote(t("2027-03-07", 0, 0)) == t("2027-03-15", 7, 45), "");
    ok("o'chiq", Plan.parse("G\tX\nS\t0\t15\t0\t\n" + L + D).nextNote(t("2026-12-23", 0, 0)) == -1 && Plan.parse("").nextNote(0) == -1, "");
    ok("vidjet hozir", Arrays.equals(p.widget(t("2026-12-23", 13, 30)), new String[] { "Hozir, 14:20 gacha", "Falsafa", "G-102 · 13:00–14:20", "Keyin: 14:30 Kelajak soati (A hafta), B-4" }), Arrays.toString(p.widget(t("2026-12-23", 13, 30))));
    ok("vidjet keyin", p.widget(t("2026-12-23", 9, 0))[0].equals("Keyingi dars"), "");
    ok("vidjet boshqa kun", p.widget(t("2026-12-24", 9, 0))[0].equals("Dushanba"), Arrays.toString(p.widget(t("2026-12-24", 9, 0))));
    ok("vidjet bo'sh", Plan.parse("").widget(t("2026-12-24", 9, 0))[1].equals("Guruhingizni tanlang") && Plan.parse("G\tX\n").widget(0)[1].startsWith("Yaqin"), "");
    ok("chegara", p.nextEdge(t("2026-12-23", 13, 0)) == t("2026-12-23", 14, 20) && p.nextEdge(t("2026-12-23", 18, 0)) == t("2026-12-24", 0, 0), "");
    System.exit(bad);
  }
}
