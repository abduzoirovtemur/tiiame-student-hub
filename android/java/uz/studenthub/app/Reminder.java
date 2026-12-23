package uz.studenthub.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.widget.RemoteViews;

/* Budilnik zanjiri: har safar faqat keyingi eslatma va keyingi vidjet yangilanishi rejalashtiriladi */
public class Reminder extends BroadcastReceiver {
  static final String CHANNEL = "dars";

  static SharedPreferences prefs(Context c) { return c.getSharedPreferences("plan", Context.MODE_PRIVATE); }

  @Override
  public void onReceive(Context c, Intent i) { tick(c); }

  static void save(Context c, String raw) {
    if (!raw.equals(prefs(c).getString("raw", null))) prefs(c).edit().putString("raw", raw).putLong("last", System.currentTimeMillis()).apply();
    tick(c);
  }

  static synchronized void tick(Context c) {
    SharedPreferences sp = prefs(c);
    Plan plan = Plan.parse(sp.getString("raw", ""));
    long now = System.currentTimeMillis(), last = Math.min(sp.getLong("last", now), now);
    last = Math.max(last, now - Plan.DAY);
    for (Plan.Note n : plan.notes(last, now)) if (n.until > now) show(c, n.lesson ? 1 : 100 + Math.abs(n.text.hashCode() % 1000), n.title, n.text, n.until - now);
    sp.edit().putLong("last", now).apply();

    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    PendingIntent note = pending(c, "note"), edge = pending(c, "edge");
    long at = plan.nextNote(now);
    am.cancel(note);
    if (at > 0) {
      try {
        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, note);
      } catch (SecurityException e) {
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, note);
      }
    }
    AppWidgetManager wm = AppWidgetManager.getInstance(c);
    int[] ids = wm.getAppWidgetIds(new ComponentName(c, Widget.class));
    am.cancel(edge);
    if (ids.length > 0) {
      wm.updateAppWidget(ids, views(c, plan.widget(now)));
      am.set(AlarmManager.RTC, plan.nextEdge(now) + 1000, edge);
    }
  }

  static PendingIntent pending(Context c, String action) {
    return PendingIntent.getBroadcast(c, 0, new Intent(c, Reminder.class).setAction(action), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }
  static PendingIntent home(Context c) {
    return PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  static RemoteViews views(Context c, String[] t) {
    RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
    int[] ids = { R.id.w_top, R.id.w_name, R.id.w_place, R.id.w_next };
    for (int i = 0; i < 4; i++) {
      v.setTextViewText(ids[i], t[i]);
      v.setViewVisibility(ids[i], t[i].isEmpty() ? android.view.View.GONE : android.view.View.VISIBLE);
    }
    v.setOnClickPendingIntent(R.id.w_root, home(c));
    return v;
  }

  /* Kanal va timeout API 26 da qo'shilgan, ilova esa API 23 kutubxonasi bilan yig'iladi: reflection orqali */
  static void show(Context c, int id, String title, String text, long ttl) {
    NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    Notification.Builder b = new Notification.Builder(c);
    if (Build.VERSION.SDK_INT >= 26) {
      try {
        Class<?> k = Class.forName("android.app.NotificationChannel");
        Object ch = k.getConstructor(String.class, CharSequence.class, int.class).newInstance(CHANNEL, "Dars va muddat eslatmalari", 4);
        NotificationManager.class.getMethod("createNotificationChannel", k).invoke(nm, ch);
        b = Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(c, CHANNEL);
        Notification.Builder.class.getMethod("setTimeoutAfter", long.class).invoke(b, ttl);
      } catch (Exception e) { return; }
    } else {
      b.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
    }
    b.setSmallIcon(R.drawable.ic_stat).setColor(0xFF059669).setContentTitle(title).setContentText(text.replace("\n", ", "))
      .setStyle(new Notification.BigTextStyle().bigText(text)).setAutoCancel(true).setShowWhen(true).setContentIntent(home(c));
    nm.notify(id, b.build());
  }
}
