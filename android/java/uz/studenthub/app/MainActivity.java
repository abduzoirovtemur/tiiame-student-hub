package uz.studenthub.app;

import android.app.Activity;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.SparseArray;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
  /* Ichki https manzil: tarmoqqa chiqmaydi, fayllar assets'dan beriladi, localStorage barqaror saqlanadi */
  static final String BASE = "https://appassets.androidplatform.net/";
  static final String HOME = BASE + "index.html";
  static final String HEMIS = "https://student.tiiame.uz";
  static final String GO = "uz.studenthub.app.GO";
  static final String EDUPAGE = "https://tiiame.edupage.org/timetable/server/";
  WebView web;
  boolean clearOnLoad, ready;
  /* Yorliqdan kelgan bo'lim, sahifa yuklangach ochiladi */
  String target;

  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    web = new WebView(this);
    web.setBackgroundColor(0xFF0A192F);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowContentAccess(false);
    web.addJavascriptInterface(new Bridge(), "TSHApp");
    web.setWebViewClient(new WebViewClient() {
      @Override
      @SuppressWarnings("deprecation")
      public boolean shouldOverrideUrlLoading(WebView v, String url) {
        if (url.startsWith(BASE)) return false;
        open(link(url));
        return true;
      }
      @Override
      public void onPageFinished(WebView v, String url) {
        if (clearOnLoad && url.startsWith(BASE)) { clearOnLoad = false; v.clearHistory(); }
        if (url.startsWith(BASE + "index")) { ready = true; go(); }
      }
      @Override
      public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
        if (!req.getUrl().toString().startsWith(BASE)) return null;
        String name = String.valueOf(req.getUrl().getLastPathSegment());
        try {
          return new WebResourceResponse(name.endsWith(".js") ? "text/javascript" : "text/html", "utf-8", getAssets().open(name));
        } catch (IOException e) {
          return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }
      }
    });
    setContentView(web);
    shortcuts();
    if (state == null) take(getIntent());
    /* 1.0 ma'lumoti file:// manzilida edi: bir marta o'qib, yangi manzilga o'tkaziladi */
    if (!getPreferences(MODE_PRIVATE).getBoolean("moved", false)) web.loadUrl("file:///android_asset/migrate.html");
    else if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
  }

  @Override
  protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    take(i);
  }

  void take(Intent i) {
    if (i == null || !GO.equals(i.getAction()) || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
    String to = i.getStringExtra("to");
    if ("hemis".equals(to)) open(link(HEMIS));
    else if (to != null && to.matches("[a-z]+")) { target = to; go(); }
  }
  void go() {
    if (!ready || target == null) return;
    web.evaluateJavascript("history.replaceState(null,'','#" + target + "');goHash()", null);
    target = null;
  }

  /* Chrome oynasi ilova ustida ochiladi: Chrome'da saqlangan parol va kirish holati shu yerda ham ishlaydi */
  static Intent link(String url) {
    Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
    if (url.startsWith("http") && !url.startsWith("https://t.me/")) {
      Bundle b = new Bundle();
      b.putBinder("android.support.customtabs.extra.SESSION", null);
      i.putExtras(b);
      i.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", 0xFF0A192F);
      i.putExtra("android.support.customtabs.extra.TITLE_VISIBILITY", 1);
    }
    return i;
  }

  /* Ikonka bosib turilganda chiqadigan yorliqlar (API 25+, reflection orqali) */
  void shortcuts() {
    if (Build.VERSION.SDK_INT < 25) return;
    try {
      Class<?> k = Class.forName("android.content.pm.ShortcutInfo$Builder");
      List<Object> list = new ArrayList<Object>();
      String[][] all = { { "hemis", "HEMIS" }, { "schedule", "Dars jadvali" }, { "tasks", "Topshiriqlar" }, { "rooms", "Bo‘sh xona" } };
      for (String[] s : all) {
        Object b = k.getConstructor(Context.class, String.class).newInstance(this, s[0]);
        k.getMethod("setShortLabel", CharSequence.class).invoke(b, s[1]);
        k.getMethod("setIcon", Icon.class).invoke(b, Icon.createWithResource(this, R.mipmap.ic_launcher));
        k.getMethod("setIntent", Intent.class).invoke(b, new Intent(GO, null, this, MainActivity.class).putExtra("to", s[0]));
        k.getMethod("setRank", int.class).invoke(b, list.size());
        list.add(k.getMethod("build").invoke(b));
      }
      Class<?> m = Class.forName("android.content.pm.ShortcutManager");
      m.getMethod("setDynamicShortcuts", List.class).invoke(getSystemService(m), list);
    } catch (Exception e) { /* yorliqlarsiz ham ishlaydi */ }
  }

  @Override
  protected void onSaveInstanceState(Bundle out) {
    super.onSaveInstanceState(out);
    web.saveState(out);
  }

  @Override
  @SuppressWarnings("deprecation")
  public void onBackPressed() {
    if (web.canGoBack()) web.goBack(); else super.onBackPressed();
  }

  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override
  protected void onResume() {
    super.onResume();
    web.onResume();
    /* Sozlamalardan qaytganda ruxsat holati yangilanadi */
    web.evaluateJavascript("typeof syncPhone=='function'&&syncPhone()", null);
  }

  @Override
  protected void onDestroy() {
    web.destroy();
    super.onDestroy();
  }

  @Override
  public void onRequestPermissionsResult(int code, String[] names, int[] res) {
    web.evaluateJavascript("syncPhone()", null);
  }

  boolean open(Intent i) {
    try {
      startActivity(i);
      return true;
    } catch (ActivityNotFoundException | SecurityException e) {
      Toast.makeText(this, "Buni ochadigan ilova topilmadi", Toast.LENGTH_LONG).show();
      return false;
    }
  }

  /* Sahifadagi window.TSHApp; faqat ilova ichidagi sahifa ochilgani uchun begona saytga ko'rinmaydi */
  class Bridge {
    final SparseArray<String> results = new SparseArray<String>();

    String legacy = "";

    @JavascriptInterface
    public void putLegacy(String json) {
      legacy = json;
      getPreferences(MODE_PRIVATE).edit().putBoolean("moved", true).apply();
      runOnUiThread(new Runnable() { public void run() { web.loadUrl(HOME); clearOnLoad = true; } });
    }

    @JavascriptInterface
    public String takeLegacy() { String x = legacy; legacy = ""; return x; }

    @JavascriptInterface
    public String version() {
      try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
    }

    @JavascriptInterface
    public boolean isDark() {
      return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    @JavascriptInterface
    public void sync(String raw) { Reminder.save(getApplicationContext(), raw); }

    @JavascriptInterface
    public boolean canNotify() {
      try {
        return (Boolean) NotificationManager.class.getMethod("areNotificationsEnabled").invoke(getSystemService(NOTIFICATION_SERVICE));
      } catch (Exception e) { return true; }
    }

    @JavascriptInterface
    public void askNotify() {
      runOnUiThread(new Runnable() {
        public void run() {
          if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 1);
          else appSettings();
        }
      });
    }

    @JavascriptInterface
    public void testNotify() {
      Reminder.show(getApplicationContext(), 2, "Eslatma ishlayapti", "Dars oldidan shu ko‘rinishda xabar keladi", 60000);
    }

    @JavascriptInterface
    public void appSettings() {
      runOnUiThread(new Runnable() { public void run() { open(new Intent("android.settings.APPLICATION_DETAILS_SETTINGS", Uri.parse("package:" + getPackageName()))); } });
    }

    @JavascriptInterface
    public boolean addWidget() {
      if (Build.VERSION.SDK_INT < 26) return false;
      try {
        AppWidgetManager m = AppWidgetManager.getInstance(MainActivity.this);
        return (Boolean) AppWidgetManager.class.getMethod("requestPinAppWidget", ComponentName.class, Bundle.class, PendingIntent.class)
          .invoke(m, new ComponentName(MainActivity.this, Widget.class), null, null);
      } catch (Exception e) { return false; }
    }

    @JavascriptInterface
    public void openFile(String name, final String type, String text) {
      final String safe = name.replaceAll("[^A-Za-z0-9._-]", "_");
      try {
        File dir = new File(getCacheDir(), "share");
        dir.mkdirs();
        FileOutputStream out = new FileOutputStream(new File(dir, safe));
        try { out.write(text.getBytes("UTF-8")); } finally { out.close(); }
      } catch (Exception e) {
        runOnUiThread(new Runnable() { public void run() { Toast.makeText(MainActivity.this, "Fayl saqlanmadi", Toast.LENGTH_LONG).show(); } });
        return;
      }
      runOnUiThread(new Runnable() {
        public void run() {
          Uri uri = Uri.parse("content://uz.studenthub.app.files/" + safe);
          Intent view = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
          try {
            startActivity(view);
          } catch (ActivityNotFoundException e) {
            Intent send = new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(android.content.ClipData.newRawUri(null, uri));
            open(Intent.createChooser(send, null));
          }
        }
      });
    }

    @JavascriptInterface
    public void post(final int id, final String path, final String body) {
      new Thread(new Runnable() {
        public void run() {
          String res = null;
          HttpURLConnection c = null;
          try {
            c = (HttpURLConnection) new URL(EDUPAGE + path).openConnection();
            c.setConnectTimeout(20000);
            c.setReadTimeout(60000);
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            OutputStream out = c.getOutputStream();
            out.write(body.getBytes("UTF-8"));
            out.close();
            if (c.getResponseCode() == 200) {
              InputStream in = c.getInputStream();
              ByteArrayOutputStream buf = new ByteArrayOutputStream();
              byte[] b = new byte[16384];
              for (int n; (n = in.read(b)) > 0; ) buf.write(b, 0, n);
              res = buf.toString("UTF-8");
            }
          } catch (Exception e) {
            res = null;
          } finally {
            if (c != null) c.disconnect();
          }
          synchronized (results) { results.put(id, res == null ? "" : res); }
          runOnUiThread(new Runnable() { public void run() { if (!isDestroyed()) web.evaluateJavascript("window.TSH_APP&&TSH_APP.done(" + id + ")", null); } });
        }
      }).start();
    }

    @JavascriptInterface
    public String take(int id) {
      synchronized (results) {
        String r = results.get(id);
        results.remove(id);
        return r == null ? "" : r;
      }
    }
  }
}
