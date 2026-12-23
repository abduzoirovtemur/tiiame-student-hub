package uz.studenthub.app;

import android.app.Activity;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.content.res.Configuration;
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

public class MainActivity extends Activity {
  /* Ichki https manzil: tarmoqqa chiqmaydi, fayllar assets'dan beriladi, localStorage barqaror saqlanadi */
  static final String BASE = "https://appassets.androidplatform.net/";
  static final String HOME = BASE + "index.html";
  static final String EDUPAGE = "https://tiiame.edupage.org/timetable/server/";
  WebView web;
  boolean clearOnLoad;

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
        open(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        return true;
      }
      @Override
      public void onPageFinished(WebView v, String url) {
        if (clearOnLoad && url.startsWith(BASE)) { clearOnLoad = false; v.clearHistory(); }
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
    /* 1.0 ma'lumoti file:// manzilida edi: bir marta o'qib, yangi manzilga o'tkaziladi */
    if (!getPreferences(MODE_PRIVATE).getBoolean("moved", false)) web.loadUrl("file:///android_asset/migrate.html");
    else if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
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
