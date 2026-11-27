package th.co.rnpexpress.assets;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.content.ActivityNotFoundException;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * RNP Assets, native Android app (no WebView). Same menus and layout as the /mobile web pages:
 * a header with the logo and language switch, and a bottom tab bar (หน้าหลัก, ทรัพย์สิน, สแกน,
 * การจอง, เพิ่มเติม) with the scanner raised in the middle. All data comes from the server's
 * JSON API (/api/app/*).
 *
 * Sign-in is by pairing with the web app, like the RNP Packing check app: a signed-in user opens
 * the "แอป Android" page on the web and scans its QR here (or signs in through the phone's
 * browser, which hands the same pair code back through rnpassets://pair).
 */
public class MainActivity extends Activity {
    private static final int REQ_CAMERA = 1;

    private SharedPreferences prefs;
    private Api api;
    private Ui ui;
    private Images images;
    private final ExecutorService io = Executors.newFixedThreadPool(2);
    private final Handler main = new Handler(Looper.getMainLooper());

    private LinearLayout shell;
    private FrameLayout content;
    private LinearLayout nav;
    private final ArrayList<Route> stack = new ArrayList<Route>();
    private QrScanView scanner;
    private Runnable afterCameraGranted;
    private long pausedAt;
    private boolean pairing;
    private boolean onPairScanner;
    private final boolean[] pairCamera = {false}; // the pairing page's camera was opened
    private boolean cameraAsked;

    /** One screen in the back stack. Its view is kept so going back restores it as it was. */
    private static final class Route {
        final String kind; // home, assets, asset, newasset, scan, bookings, booking, more
        int id;
        String q = "", status = "";
        boolean allHistory;
        final boolean[] camera = {false}; // scan page: the camera was opened (handheld code box otherwise)
        boolean dirty = true;
        String flash; boolean flashOk;
        FrameLayout holder;
        ScrollView scroll;
        LinearLayout page;
        // asset list paging
        LinearLayout list; TextView more; int nextOffset = -1;
        Route(String kind) { this.kind = kind; }
        String tab() {
            if (kind.equals("asset") || kind.equals("newasset")) return "assets";
            if (kind.equals("booking")) return "bookings";
            return kind;
        }
    }

    private interface Job { JSONObject run() throws Exception; }
    private interface Done { void ok(JSONObject j); }

    // ------------------------------------------------------------------ lifecycle

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("app", MODE_PRIVATE);
        I18n.setLang(prefs.getString("lang", "th"));
        api = new Api(this, prefs);
        ui = new Ui(this);
        images = new Images(api);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        w.setStatusBarColor(Ui.ORANGE_600);
        w.setNavigationBarColor(Color.WHITE);
        if (Build.VERSION.SDK_INT >= 26) w.getDecorView().setSystemUiVisibility(0x10); // SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR (API 26; the build uses the API 23 SDK)
        if (!handleLink(getIntent())) start();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleLink(intent);
    }

    @Override
    protected void onPause() {
        super.onPause();
        pausedAt = SystemClock.elapsedRealtime();
        if (scanner != null) scanner.stop();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (scanner != null) { startCamera(false); return; }
        Route r = current();
        // Back after a while (another app, the browser): show fresh data.
        if (r != null && pausedAt > 0 && SystemClock.elapsedRealtime() - pausedAt > 30000) load(r);
    }

    @Override
    public void onBackPressed() {
        if (shell == null && onPairScanner) { showPair(null); return; } // pairing scanner -> pairing page
        if (stack.size() > 1) {
            leave(stack.remove(stack.size() - 1));
            show(current());
        } else if (current() != null && !current().kind.equals("home")) {
            tab("home");
        } else {
            super.onBackPressed();
        }
    }

    private void start() {
        if (!api.paired()) showPair(null);
        else tab("home");
    }

    /** rnpassets://pair?c=<code>: the web's pairing QR scanned by the phone camera, or the browser sign-in coming back. */
    private boolean handleLink(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data == null || !"rnpassets".equals(data.getScheme())) return false;
        String code = data.getQueryParameter("c");
        if (code == null || code.isEmpty()) { start(); return true; }
        pair(code);
        return true;
    }

    // ------------------------------------------------------------------ pairing (sign-in)

    private void showPair(String error) {
        stopScanner();
        onPairScanner = false;
        stack.clear();
        ScrollView sv = new ScrollView(this);
        sv.setFillViewport(true);
        sv.setBackgroundColor(Ui.ZINC_100);
        LinearLayout page = ui.vbox();
        page.setGravity(Gravity.CENTER_HORIZONTAL);
        page.setPadding(ui.dp(20), ui.dp(40), ui.dp(20), ui.dp(24));
        sv.addView(page, new ViewGroup.LayoutParams(Ui.MATCH, Ui.WRAP));

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.rnp_logo);
        logo.setAdjustViewBounds(true);
        page.addView(logo, new LinearLayout.LayoutParams(ui.dp(160), Ui.WRAP));
        TextView app = ui.text("Asset Management", 13, Ui.ZINC_500);
        app.setPadding(0, ui.dp(4), 0, ui.dp(24));
        page.addView(app);

        LinearLayout card = ui.card();
        card.setPadding(ui.dp(20), ui.dp(20), ui.dp(20), ui.dp(20));
        page.addView(card, ui.below(16));
        card.addView(ui.bold(I18n.t("เชื่อมต่อแอปกับระบบ"), 20, Ui.ZINC_900), ui.below(12));
        String[] steps = {
                I18n.t("เปิดเว็บ RNP Assets บนคอมพิวเตอร์ แล้วเข้าสู่ระบบ"),
                I18n.t("ไปที่เมนู \"แอป Android\""),
                I18n.t("กดปุ่มด้านล่าง แล้วสแกน QR บนหน้าจอด้วยเครื่อง handheld หรือกล้อง"),
        };
        for (int i = 0; i < steps.length; i++) {
            LinearLayout row = ui.hbox();
            row.setGravity(Gravity.TOP);
            TextView n = ui.bold(String.valueOf(i + 1), 13, Ui.ORANGE_700);
            n.setGravity(Gravity.CENTER);
            n.setBackground(Ui.round(Ui.ORANGE_100, ui.dp(12), 0, 0));
            row.addView(n, Ui.lp(ui.dp(24), ui.dp(24)));
            TextView tx = ui.text(steps[i], 15, Ui.ZINC_700);
            tx.setPadding(ui.dp(10), ui.dp(2), 0, 0);
            row.addView(tx, Ui.weight(1));
            card.addView(row, ui.below(10));
        }
        if (error != null) card.addView(flashView(error, false), ui.below(4));
        card.addView(ui.button(I18n.t("สแกน QR เพื่อเชื่อมต่อ"), Ui.PRIMARY, new View.OnClickListener() {
            @Override public void onClick(View v) { showPairScanner(); }
        }), topMargin(8));
        card.addView(ui.button(I18n.t("เข้าสู่ระบบผ่านเบราว์เซอร์"), Ui.SECONDARY, new View.OnClickListener() {
            @Override public void onClick(View v) { openWeb("/app/login"); }
        }), topMargin(10));
        TextView hint = ui.text(I18n.t("ใช้เมื่อเปิดแอปบนมือถือเครื่องเดียวกับที่จะเข้าสู่ระบบ"), 12, Ui.ZINC_500);
        hint.setPadding(0, ui.dp(6), 0, 0);
        card.addView(hint);

        page.addView(langSwitch(new Runnable() { @Override public void run() { showPair(null); } }), ui.below(12));
        TextView foot = ui.text(api.base().replace("https://", "") + " · v" + BuildInfo.VERSION, 12, Ui.ZINC_400);
        page.addView(foot);
        shell = null;
        setContentView(sv);
    }

    /** Pairing: the same scan card as the scan page, for the QR on the web's "แอป Android" page. */
    private void showPairScanner() {
        stopScanner();
        onPairScanner = true;
        ScrollView sv = new ScrollView(this);
        sv.setFillViewport(true);
        sv.setBackgroundColor(Ui.ZINC_100);
        LinearLayout page = ui.vbox();
        page.setPadding(ui.dp(16), ui.dp(24), ui.dp(16), ui.dp(24));
        sv.addView(page, new ViewGroup.LayoutParams(Ui.MATCH, Ui.WRAP));
        page.addView(ui.bold(I18n.t("สแกน QR เพื่อเชื่อมต่อ"), 20, Ui.ZINC_900), ui.below(4));
        page.addView(ui.text(I18n.t("สแกน QR บนหน้า \"แอป Android\" ของเว็บด้วยเครื่อง handheld หรือแตะไอคอนกล้องเพื่อสแกนด้วยกล้อง"), 14, Ui.ZINC_500), ui.below(16));
        scanBox(page, I18n.t("QR สำหรับเชื่อมต่อ"), I18n.t("สแกน QR สำหรับเชื่อมต่อแอป"), null, I18n.t("เชื่อมต่อ"), false, pairCamera,
                new CodeHandler() {
                    @Override public void handle(String text, TextView status) {
                        if (text.regionMatches(true, 0, "rnpassets://pair", 0, 16)) {
                            String code = Uri.parse(text).getQueryParameter("c");
                            pair(code == null ? "" : code);
                        } else {
                            status.setText(I18n.t("QR นี้ไม่ใช่ QR สำหรับเชื่อมต่อแอป"));
                            main.postDelayed(new Runnable() { @Override public void run() { if (scanner != null) scanner.resume(); } }, 1500);
                        }
                    }
                });
        page.addView(ui.button(I18n.t("ยกเลิก"), Ui.SECONDARY, new View.OnClickListener() {
            @Override public void onClick(View v) { showPair(null); }
        }), Ui.lp(Ui.MATCH, Ui.WRAP));
        shell = null;
        setContentView(sv);
    }

    private void pair(final String code) {
        if (pairing) return;
        pairing = true;
        stopScanner();
        onPairScanner = false;
        FrameLayout f = new FrameLayout(this);
        f.setBackgroundColor(Ui.ZINC_100);
        f.addView(spinner());
        setContentView(f);
        io.execute(new Runnable() {
            @Override public void run() {
                String err = null; JSONObject j = null;
                try {
                    JSONObject b = new JSONObject();
                    b.put("code", code);
                    b.put("device", (Build.MANUFACTURER + " " + Build.MODEL).trim());
                    j = api.postNoAuth("/api/app/pair", b);
                } catch (Exception e) { err = message(e); }
                final String error = err; final JSONObject res = j;
                main.post(new Runnable() {
                    @Override public void run() {
                        pairing = false;
                        if (error != null || res == null || res.optString("token").isEmpty()) { showPair(error); return; }
                        prefs.edit().putString("token", res.optString("token")).putString("name", res.optString("name"))
                                .putString("email", res.optString("email")).putString("role", res.optString("role")).apply();
                        shell = null;
                        Toast.makeText(MainActivity.this, I18n.t("เชื่อมต่อแล้ว เข้าสู่ระบบเป็น {name}").replace("{name}", res.optString("name")), Toast.LENGTH_LONG).show();
                        tab("home");
                    }
                });
            }
        });
    }

    private void signedOut(String msg) {
        prefs.edit().remove("token").apply();
        showPair(msg);
    }

    // ------------------------------------------------------------------ shell: header, content, bottom tabs

    private void buildShell() {
        shell = ui.vbox();
        shell.setBackgroundColor(Ui.ZINC_100);
        shell.setClipChildren(false);

        LinearLayout header = ui.hbox();
        header.setBackgroundColor(Color.WHITE);
        header.setPadding(ui.dp(16), 0, ui.dp(12), 0);
        header.setElevation(ui.dp(1));
        LinearLayout brand = ui.hbox();
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.rnp_logo);
        logo.setAdjustViewBounds(true);
        brand.addView(logo, Ui.lp(Ui.WRAP, ui.dp(28)));
        TextView name = ui.bold("Assets", 14, Ui.ZINC_600);
        name.setPadding(ui.dp(8), 0, 0, 0);
        brand.addView(name);
        brand.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { tab("home"); } });
        header.addView(brand, Ui.weight(1));
        header.addView(langSwitch(new Runnable() { @Override public void run() { relabel(); } }));
        shell.addView(header, Ui.lp(Ui.MATCH, ui.dp(56)));

        content = new FrameLayout(this);
        shell.addView(content, new LinearLayout.LayoutParams(Ui.MATCH, 0, 1));

        nav = ui.hbox();
        nav.setClipChildren(false);
        nav.setBackgroundColor(Color.WHITE);
        nav.setElevation(ui.dp(8));
        shell.addView(nav, Ui.lp(Ui.MATCH, ui.dp(64)));
        buildNav();
        setContentView(shell);
    }

    private static final String[][] TABS = {
            {"home", "🏠", "หน้าหลัก"},
            {"assets", "📦", "ทรัพย์สิน"},
            {"scan", "📷", "สแกน"},
            {"bookings", "📅", "การจอง"},
            {"more", "☰", "เพิ่มเติม"},
    };

    private void buildNav() {
        nav.removeAllViews();
        String active = current() == null ? "home" : current().tab();
        for (final String[] t : TABS) {
            boolean on = t[0].equals(active);
            boolean mid = t[0].equals("scan");
            LinearLayout item = ui.vbox();
            item.setGravity(Gravity.CENTER);
            item.setClipChildren(false);
            TextView icon = ui.text(t[1], mid ? 24 : 20, Color.WHITE);
            icon.setGravity(Gravity.CENTER);
            LinearLayout.LayoutParams ip;
            if (mid) {
                icon.setBackground(Ui.round(Ui.ORANGE_600, ui.dp(28), Color.WHITE, ui.dp(4)));
                icon.setElevation(ui.dp(6));
                ip = Ui.lp(ui.dp(60), ui.dp(60));
                ip.topMargin = -ui.dp(26);
            } else {
                if (on) icon.setBackground(Ui.round(Ui.ORANGE_50, ui.dp(16), 0, 0));
                ip = Ui.lp(ui.dp(48), ui.dp(32));
            }
            item.addView(icon, ip);
            TextView label = ui.text(I18n.t(t[2]), 11, on ? Ui.ORANGE_700 : Ui.ZINC_500);
            if (on) label.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
            label.setGravity(Gravity.CENTER);
            item.addView(label);
            item.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    Route cur = current();
                    if (cur != null && stack.size() == 1 && cur.kind.equals(t[0])) { load(cur); return; } // tap again: refresh
                    tab(t[0]);
                }
            });
            nav.addView(item, new LinearLayout.LayoutParams(0, Ui.MATCH, 1));
        }
    }

    /** TH | EN switch, as on the web header. */
    private View langSwitch(final Runnable after) {
        LinearLayout box = ui.hbox();
        box.setBackground(Ui.round(Color.WHITE, ui.dp(8), Ui.ZINC_300, ui.dp(1)));
        box.setPadding(ui.dp(2), ui.dp(2), ui.dp(2), ui.dp(2));
        for (final String code : new String[]{"th", "en"}) {
            boolean on = code.equals(I18n.lang());
            TextView t = ui.bold(code.toUpperCase(), 12, on ? Color.WHITE : Ui.ZINC_600);
            t.setGravity(Gravity.CENTER);
            t.setPadding(ui.dp(10), ui.dp(6), ui.dp(10), ui.dp(6));
            if (on) t.setBackground(Ui.round(Ui.ORANGE_600, ui.dp(6), 0, 0));
            t.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    if (code.equals(I18n.lang())) return;
                    I18n.setLang(code);
                    prefs.edit().putString("lang", code).apply();
                    after.run();
                }
            });
            box.addView(t);
        }
        return box;
    }

    /** Language changed: rebuild the chrome and reload every screen in the stack. */
    private void relabel() {
        ArrayList<Route> keep = new ArrayList<Route>(stack);
        stopScanner();
        buildShell();
        stack.clear();
        stack.addAll(keep);
        for (Route r : stack) { r.dirty = true; r.holder = null; }
        show(current());
    }

    private Route current() { return stack.isEmpty() ? null : stack.get(stack.size() - 1); }

    private void tab(String kind) {
        for (Route r : stack) leave(r);
        stack.clear();
        go(new Route(kind));
    }

    private void go(Route r) {
        if (current() != null) leave(current());
        stack.add(r);
        show(r);
    }

    private void leave(Route r) {
        if (r != null && r.kind.equals("scan")) stopScanner();
    }

    private void show(Route r) {
        if (shell == null) buildShell();
        if (r.holder == null) {
            r.holder = new FrameLayout(this);
            r.dirty = true;
        }
        content.removeAllViews();
        if (r.holder.getParent() != null) ((ViewGroup) r.holder.getParent()).removeView(r.holder);
        content.addView(r.holder, new FrameLayout.LayoutParams(Ui.MATCH, Ui.MATCH));
        buildNav();
        hideKeyboard();
        if (r.dirty || r.kind.equals("scan")) load(r); // the scanner restarts with a fresh camera view
    }

    /** A fresh scrolling page for a route; returns the column to fill. */
    private LinearLayout page(Route r) {
        int y = r.scroll != null ? r.scroll.getScrollY() : 0;
        r.holder.removeAllViews();
        r.scroll = new ScrollView(this);
        r.scroll.setFillViewport(true);
        r.page = ui.vbox();
        r.page.setPadding(ui.dp(16), ui.dp(16), ui.dp(16), ui.dp(40));
        r.scroll.addView(r.page, new ViewGroup.LayoutParams(Ui.MATCH, Ui.WRAP));
        r.holder.addView(r.scroll, new FrameLayout.LayoutParams(Ui.MATCH, Ui.MATCH));
        if (r.flash != null) {
            r.page.addView(flashView(r.flash, r.flashOk), ui.below(16));
            r.flash = null;
            y = 0;
        }
        final int keepY = y;
        if (keepY > 0) r.scroll.post(new Runnable() { @Override public void run() { r_scroll(keepY); } });
        return r.page;
    }

    private void r_scroll(int y) { Route r = current(); if (r != null && r.scroll != null) r.scroll.scrollTo(0, y); }

    private View spinner() {
        ProgressBar p = new ProgressBar(this);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ui.dp(40), ui.dp(40), Gravity.CENTER);
        p.setLayoutParams(lp);
        return p;
    }

    /** Loads a route's data and draws it. */
    private void load(final Route r) {
        r.dirty = false;
        if (r.kind.equals("scan")) { renderScan(r); return; }
        if (r.kind.equals("more")) { renderMore(r); return; }
        if (r.page == null || r.holder.getChildCount() == 0) {
            r.holder.removeAllViews();
            r.holder.addView(spinner());
        }
        call(r, new Job() {
            @Override public JSONObject run() throws Exception { return api.get(path(r)); }
        }, new Done() {
            @Override public void ok(JSONObject j) { render(r, j); }
        });
    }

    private String path(Route r) {
        if (r.kind.equals("home")) return "/api/app/home";
        if (r.kind.equals("assets")) return "/api/app/assets?q=" + Api.enc(r.q) + "&status=" + Api.enc(r.status);
        if (r.kind.equals("asset")) return "/api/app/assets/" + r.id + (r.allHistory ? "?history=all" : "");
        if (r.kind.equals("newasset")) return "/api/app/asset-form";
        if (r.kind.equals("bookings")) return "/api/app/bookings?status=" + Api.enc(r.status);
        return "/api/app/bookings/" + r.id;
    }

    private void render(Route r, JSONObject j) {
        if (r.kind.equals("home")) renderHome(r, j);
        else if (r.kind.equals("assets")) renderAssets(r, j);
        else if (r.kind.equals("asset")) renderAsset(r, j);
        else if (r.kind.equals("newasset")) renderNewAsset(r, j);
        else if (r.kind.equals("bookings")) renderBookings(r, j);
        else if (r.kind.equals("booking")) renderBooking(r, j);
    }

    /** Runs a server call off the main thread; failures show on the route's page (or sign the app out). */
    private void call(final Route r, final Job job, final Done done) {
        io.execute(new Runnable() {
            @Override public void run() {
                JSONObject res = null; Exception err = null;
                try { res = job.run(); } catch (Exception e) { err = e; }
                final JSONObject j = res; final Exception e = err;
                main.post(new Runnable() {
                    @Override public void run() {
                        if (isFinishing()) return;
                        if (r != null && r.holder == null) { r.dirty = true; return; } // screen was rebuilt meanwhile (language switch)
                        if (e == null) { done.ok(j); return; }
                        if (e instanceof Api.HttpError && ((Api.HttpError) e).signedOut()) { signedOut(e.getMessage()); return; }
                        if (r != null) showError(r, message(e));
                        else Toast.makeText(MainActivity.this, message(e), Toast.LENGTH_LONG).show();
                    }
                });
            }
        });
    }

    private String message(Exception e) {
        if (e instanceof Api.HttpError) return e.getMessage();
        if (e instanceof javax.net.ssl.SSLException) return I18n.t("ใบรับรองของเซิร์ฟเวอร์ไม่ตรงกับแอป กรุณาติดตั้งแอปเวอร์ชันล่าสุด");
        if (e instanceof java.io.IOException) return I18n.t("เชื่อมต่อระบบไม่ได้ ตรวจว่าเชื่อมต่อ Wi-Fi ของบริษัทหรือ VPN อยู่");
        return I18n.t("เกิดข้อผิดพลาด") + ": " + e;
    }

    /** A load failed: message and retry on an empty page; an action failed: a red box on top of the page. */
    private void showError(final Route r, String msg) {
        if (r.page == null || r.page.getParent() == null || r.holder.getChildCount() == 0 || !(r.holder.getChildAt(0) instanceof ScrollView)) {
            LinearLayout p = page(r);
            p.setGravity(Gravity.CENTER_HORIZONTAL);
            TextView t = ui.text("⚠️ " + msg, 15, Ui.ZINC_700);
            t.setGravity(Gravity.CENTER);
            t.setPadding(ui.dp(8), ui.dp(48), ui.dp(8), ui.dp(16));
            p.addView(t);
            p.addView(ui.button(I18n.t("ลองอีกครั้ง"), Ui.PRIMARY, new View.OnClickListener() {
                @Override public void onClick(View v) { load(r); }
            }), Ui.lp(Ui.MATCH, Ui.WRAP));
            r.page = null;
            return;
        }
        View old = r.page.findViewWithTag("flash");
        if (old != null) r.page.removeView(old);
        View f = flashView(msg, false);
        r.page.addView(f, 0, ui.below(16));
        r.scroll.smoothScrollTo(0, 0);
    }

    private View flashView(String msg, boolean ok) {
        TextView t = ui.text((ok ? "✓ " : "⚠️ ") + msg, 14, ok ? Ui.EMERALD_800 : Ui.RED_800);
        t.setPadding(ui.dp(16), ui.dp(12), ui.dp(16), ui.dp(12));
        t.setBackground(Ui.round(ok ? 0xFFECFDF5 : Ui.RED_50, ui.dp(8), ok ? 0xFFA7F3D0 : Ui.RED_200, ui.dp(1)));
        t.setTag("flash");
        return t;
    }

    /** A change went through: every screen shows fresh data, this one with the green message. */
    private void changed(Route r, JSONObject res) {
        for (Route x : stack) x.dirty = true;
        String msg = res.optString("message", "");
        if (!msg.isEmpty()) { r.flash = msg; r.flashOk = true; }
        load(r);
    }

    private void post(final Route r, final String path, final JSONObject body) {
        call(r, new Job() {
            @Override public JSONObject run() throws Exception { return api.post(path, body); }
        }, new Done() {
            @Override public void ok(JSONObject j) { changed(r, j); }
        });
    }

    // ------------------------------------------------------------------ common pieces

    private LinearLayout.LayoutParams topMargin(int dp) {
        LinearLayout.LayoutParams p = Ui.lp(Ui.MATCH, Ui.WRAP);
        p.topMargin = ui.dp(dp);
        return p;
    }

    /** Page title with an optional count line (MTitle). */
    private void title(LinearLayout p, String title, String sub) {
        p.addView(ui.bold(title, 22, Ui.ZINC_900));
        if (sub != null) p.addView(ui.text(sub, 14, Ui.ZINC_500));
        View gap = new View(this);
        p.addView(gap, Ui.lp(1, ui.dp(16)));
    }

    private void backLink(LinearLayout p, String label) {
        TextView t = ui.bold("‹ " + label, 15, Ui.ORANGE_700);
        t.setMinHeight(ui.dp(44));
        t.setGravity(Gravity.CENTER_VERTICAL);
        t.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { onBackPressed(); } });
        p.addView(t, new LinearLayout.LayoutParams(Ui.WRAP, Ui.WRAP));
    }

    /** Rounded search field with 🔍; Enter runs the search. */
    private EditText searchBox(String value, final SearchAction action) {
        final EditText e = new EditText(this);
        e.setText(value);
        e.setHint("🔍  " + I18n.t("ค้นหาชื่อ รหัส RNP ซีเรียล ผู้ถือครอง..."));
        e.setTextSize(16);
        e.setSingleLine(true);
        e.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        e.setInputType(InputType.TYPE_CLASS_TEXT);
        e.setPadding(ui.dp(16), 0, ui.dp(16), 0);
        e.setMinHeight(ui.dp(50));
        e.setBackground(Ui.round(Color.WHITE, ui.dp(12), Ui.ZINC_300, ui.dp(1)));
        e.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            @Override public boolean onEditorAction(TextView v, int id, KeyEvent ev) {
                if (id == EditorInfo.IME_ACTION_SEARCH || (ev != null && ev.getKeyCode() == KeyEvent.KEYCODE_ENTER && ev.getAction() == KeyEvent.ACTION_DOWN)) {
                    hideKeyboard();
                    action.search(e.getText().toString().trim());
                    return true;
                }
                return false;
            }
        });
        return e;
    }

    private interface SearchAction { void search(String q); }

    private EditText input(String hint, boolean multi) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setTextSize(16);
        e.setPadding(ui.dp(12), ui.dp(10), ui.dp(12), ui.dp(10));
        e.setBackground(Ui.round(Color.WHITE, ui.dp(8), Ui.ZINC_300, ui.dp(1)));
        if (multi) {
            e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
            e.setMinLines(2);
            e.setGravity(Gravity.TOP);
        } else {
            e.setSingleLine(true);
            e.setMinHeight(ui.dp(50));
        }
        return e;
    }

    private void chips(LinearLayout p, JSONArray items, String active, final ChipAction action) {
        HorizontalScrollView hs = new HorizontalScrollView(this);
        hs.setHorizontalScrollBarEnabled(false);
        LinearLayout row = ui.hbox();
        for (int i = 0; i < items.length(); i++) {
            final JSONObject c = items.optJSONObject(i);
            TextView chip = ui.chip(c.optString("label"), c.optString("key").equals(active), new View.OnClickListener() {
                @Override public void onClick(View v) { action.pick(c.optString("key")); }
            });
            LinearLayout.LayoutParams lp = Ui.lp(Ui.WRAP, ui.dp(40));
            lp.rightMargin = ui.dp(8);
            row.addView(chip, lp);
        }
        hs.addView(row);
        p.addView(hs, ui.below(12));
    }

    private interface ChipAction { void pick(String key); }

    private void openAsset(int id) { Route r = new Route("asset"); r.id = id; go(r); }

    private void openBooking(int id) { Route r = new Route("booking"); r.id = id; go(r); }

    private void openAssets(String q, String status) {
        for (Route x : stack) leave(x);
        stack.clear();
        Route r = new Route("assets"); r.q = q; r.status = status;
        go(r);
    }

    private void openBookings(String status) {
        for (Route x : stack) leave(x);
        stack.clear();
        Route r = new Route("bookings"); r.status = status;
        go(r);
    }

    /** Pages the app doesn't have open the full web version in the phone's browser. */
    private void openWeb(String path) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(api.base() + path)));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, I18n.t("ไม่พบเบราว์เซอร์ในเครื่อง"), Toast.LENGTH_LONG).show();
        }
    }

    private void hideKeyboard() {
        View f = getCurrentFocus();
        if (f != null) ((InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(f.getWindowToken(), 0);
    }

    private int num(JSONObject j, String k) { return j.optInt(k, 0); }

    // ------------------------------------------------------------------ หน้าหลัก

    private void renderHome(final Route r, JSONObject j) {
        LinearLayout p = page(r);
        p.addView(ui.text(I18n.t("สวัสดี"), 14, Ui.ZINC_500));
        p.addView(ui.bold(j.optString("name"), 22, Ui.ZINC_900), ui.below(16));

        p.addView(searchBox("", new SearchAction() { @Override public void search(String q) { openAssets(q, ""); } }), ui.below(16));

        LinearLayout big = ui.hbox();
        TextView scan = bigButton("📷", I18n.t("สแกน QR"), true);
        scan.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { tab("scan"); } });
        TextView ret = bigButton("📥", I18n.t("รับคืน / กำลังยืม"), false);
        ret.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { openBookings("ongoing"); } });
        LinearLayout.LayoutParams l1 = Ui.weight(1); l1.rightMargin = ui.dp(6);
        LinearLayout.LayoutParams l2 = Ui.weight(1); l2.leftMargin = ui.dp(6);
        big.addView(scan, l1);
        big.addView(ret, l2);
        p.addView(big, ui.below(16));

        if (!j.isNull("overdue_text")) {
            TextView o = ui.bold("⏰ " + j.optString("overdue_text"), 14, Ui.RED_800);
            o.setPadding(ui.dp(16), ui.dp(12), ui.dp(16), ui.dp(12));
            o.setBackground(Ui.round(Ui.RED_50, ui.dp(12), Ui.RED_200, ui.dp(1)));
            o.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { openBookings("ongoing"); } });
            p.addView(o, ui.below(16));
        }

        LinearLayout row1 = ui.hbox(), row2 = ui.hbox();
        row1.addView(tile(I18n.t("ทรัพย์สินทั้งหมด"), num(j, "total"), Ui.ZINC_800, ""), tileLp(true));
        row1.addView(tile(I18n.t("พร้อมใช้งาน"), num(j, "available"), Ui.EMERALD_700, "available"), tileLp(false));
        row2.addView(tile(I18n.t("ถูกยืมออก"), num(j, "checked_out"), Ui.AMBER_700, "checked_out"), tileLp(true));
        row2.addView(tile(I18n.t("ซ่อมบำรุง"), num(j, "maintenance"), Ui.ORANGE_700, "maintenance"), tileLp(false));
        p.addView(row1, ui.below(12));
        p.addView(row2, ui.below(16));

        TextView all = ui.link(I18n.t("ดูทั้งหมด"));
        all.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { tab("bookings"); } });
        LinearLayout sec = ui.section(I18n.t("การจองที่กำลังดำเนินการ"), all, true);
        bookingList(Ui.body(sec), j.optJSONArray("bookings"), I18n.t("ยังไม่มีการจอง"));
        p.addView(sec, ui.below(16));

        LinearLayout act = ui.section(I18n.t("ความเคลื่อนไหวล่าสุด"), null, true);
        JSONArray a = j.optJSONArray("activity");
        if (a == null || a.length() == 0) Ui.body(act).addView(ui.empty(I18n.t("ยังไม่มีความเคลื่อนไหว")));
        else for (int i = 0; i < a.length(); i++) ui.addRow(Ui.body(act), activityRow(a.optJSONObject(i)));
        p.addView(act, ui.below(16));
    }

    private TextView bigButton(String icon, String label, boolean primary) {
        TextView t = ui.bold(icon + "\n" + label, 15, primary ? Color.WHITE : Ui.ZINC_800);
        t.setGravity(Gravity.CENTER);
        t.setMinHeight(ui.dp(84));
        t.setPadding(ui.dp(8), ui.dp(10), ui.dp(8), ui.dp(10));
        t.setLineSpacing(ui.dp(4), 1f);
        t.setBackground(primary ? Ui.round(Ui.ORANGE_600, ui.dp(12), 0, 0) : Ui.round(Color.WHITE, ui.dp(12), Ui.ZINC_200, ui.dp(1)));
        t.setElevation(ui.dp(1));
        return t;
    }

    private LinearLayout.LayoutParams tileLp(boolean left) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, Ui.MATCH, 1);
        if (left) lp.rightMargin = ui.dp(6); else lp.leftMargin = ui.dp(6);
        return lp;
    }

    private View tile(String label, int value, int color, final String status) {
        LinearLayout c = ui.card();
        c.setPadding(ui.dp(16), ui.dp(16), ui.dp(16), ui.dp(16));
        c.addView(ui.text(label, 12, Ui.ZINC_500));
        TextView v = ui.bold(String.valueOf(value), 26, color);
        v.setPadding(0, ui.dp(4), 0, 0);
        c.addView(v);
        c.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View x) { openAssets("", status); } });
        return c;
    }

    private void bookingList(LinearLayout body, JSONArray items, String empty) {
        if (items == null || items.length() == 0) { body.addView(ui.empty(empty)); return; }
        for (int i = 0; i < items.length(); i++) {
            final JSONObject b = items.optJSONObject(i);
            ui.addRow(body, ui.bookingRow(b, new View.OnClickListener() {
                @Override public void onClick(View v) { openBooking(b.optInt("id")); }
            }));
        }
    }

    private void assetList(LinearLayout body, JSONArray items) {
        for (int i = 0; items != null && i < items.length(); i++) {
            final JSONObject a = items.optJSONObject(i);
            ui.addRow(body, ui.assetRow(a, images, new View.OnClickListener() {
                @Override public void onClick(View v) { openAsset(a.optInt("id")); }
            }));
        }
    }

    private View activityRow(final JSONObject a) {
        LinearLayout row = ui.hbox();
        row.setGravity(Gravity.TOP);
        row.setPadding(ui.dp(16), ui.dp(12), ui.dp(16), ui.dp(12));
        row.addView(ui.text(a.optString("icon"), 18, Ui.ZINC_900));
        LinearLayout col = ui.vbox();
        col.setPadding(ui.dp(12), 0, 0, 0);
        col.addView(Ui.oneLine(ui.bold(a.optString("title"), 14, Ui.ZINC_900)));
        TextView m = ui.text(a.optString("message"), 14, Ui.ZINC_600);
        m.setMaxLines(2);
        col.addView(m);
        col.addView(ui.text(a.optString("actor") + " · " + a.optString("at"), 12, Ui.ZINC_400));
        row.addView(col, Ui.weight(1));
        if (!a.isNull("asset_id")) ui.tap(row, new View.OnClickListener() {
            @Override public void onClick(View v) { openAsset(a.optInt("asset_id")); }
        });
        return row;
    }

    // ------------------------------------------------------------------ ทรัพย์สิน

    private void renderAssets(final Route r, JSONObject j) {
        LinearLayout p = page(r);
        title(p, I18n.t("ทรัพย์สิน"), j.optString("count_text"));
        p.addView(ui.button("➕ " + I18n.t("เพิ่มทรัพย์สิน"), Ui.PRIMARY, new View.OnClickListener() {
            @Override public void onClick(View v) { go(new Route("newasset")); }
        }), Ui.lp(Ui.MATCH, Ui.WRAP));
        p.addView(new View(this), Ui.lp(1, ui.dp(12)));
        p.addView(searchBox(r.q, new SearchAction() {
            @Override public void search(String q) { r.q = q; load(r); }
        }), ui.below(12));
        chips(p, j.optJSONArray("statuses"), r.status, new ChipAction() {
            @Override public void pick(String key) { r.status = key; r.scroll = null; load(r); }
        });
        LinearLayout card = ui.card();
        r.list = card;
        JSONArray items = j.optJSONArray("items");
        if (items == null || items.length() == 0) card.addView(ui.empty(I18n.t("ไม่พบทรัพย์สินที่ตรงกับการค้นหา")));
        else assetList(card, items);
        p.addView(card, ui.below(16));
        r.nextOffset = j.isNull("next_offset") ? -1 : j.optInt("next_offset");
        final int count = j.optInt("count");
        r.more = ui.button("", Ui.SECONDARY, new View.OnClickListener() {
            @Override public void onClick(View v) { moreAssets(r, count); }
        });
        p.addView(r.more, Ui.lp(Ui.MATCH, Ui.WRAP));
        moreLabel(r, count, items == null ? 0 : items.length());
    }

    private void moreLabel(Route r, int count, int shown) {
        if (r.nextOffset < 0) { r.more.setVisibility(View.GONE); return; }
        r.more.setText(I18n.t("แสดงเพิ่ม ({n} รายการที่เหลือ)").replace("{n}", String.valueOf(count - shown)));
    }

    private void moreAssets(final Route r, final int count) {
        if (r.nextOffset < 0) return;
        r.more.setEnabled(false);
        final int offset = r.nextOffset;
        call(r, new Job() {
            @Override public JSONObject run() throws Exception { return api.get(path(r) + "&offset=" + offset); }
        }, new Done() {
            @Override public void ok(JSONObject j) {
                assetList(r.list, j.optJSONArray("items"));
                r.nextOffset = j.isNull("next_offset") ? -1 : j.optInt("next_offset");
                r.more.setEnabled(true);
                int shown = 0;
                for (int i = 0; i < r.list.getChildCount(); i++) if (r.list.getChildAt(i) instanceof LinearLayout) shown++;
                moreLabel(r, count, shown);
            }
        });
    }


    // ------------------------------------------------------------------ ทรัพย์สิน: เพิ่มใหม่

    /**
     * New asset. Picking หมวดหมู่ and ปีที่จัดทำ (ค.ศ.) asks the server for the next running number of
     * that category in that year and fills in รหัสทรัพย์สิน RNP, saying which number was used last.
     * The number can be typed over; it is refilled only while it is still the one filled in.
     */
    private void renderNewAsset(final Route r, JSONObject j) {
        LinearLayout p = page(r);
        backLink(p, I18n.t("ทรัพย์สิน"));
        title(p, I18n.t("เพิ่มทรัพย์สิน"), I18n.t("ระบบจะออกรหัสทรัพย์สินและ QR ให้อัตโนมัติ"));

        final JSONArray cats = j.optJSONArray("categories");
        final JSONArray years = j.optJSONArray("years");
        final JSONArray locs = j.optJSONArray("locations");
        final int[] catId = {0};
        final int[] year = {j.optInt("default_year")};
        final int[] locId = {0};
        final int[] holderId = {0};
        final String[] auto = {""};

        LinearLayout card = ui.card();
        card.setPadding(ui.dp(16), ui.dp(8), ui.dp(16), ui.dp(16));

        final EditText title = input(I18n.t("เช่น MacBook Pro 14 นิ้ว"), false);
        field(card, I18n.t("ชื่อทรัพย์สิน *"), title);

        final TextView catPick = pickerField(I18n.t("— ไม่ระบุ —"));
        field(card, I18n.t("หมวดหมู่"), catPick);
        final TextView yearPick = pickerField(String.valueOf(year[0]));
        field(card, I18n.t("ปีที่จัดทำ (ค.ศ.)"), yearPick);

        final EditText rnp = input(j.optString("prefix") + "-" + year[0] + "-01-0001", false);
        rnp.setTypeface(Typeface.MONOSPACE);
        rnp.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        field(card, I18n.t("รหัสทรัพย์สิน RNP"), rnp);
        final TextView rnpHint = ui.text(I18n.t("เลือกหมวดหมู่และปี ระบบจะกรอกเลขลำดับถัดไปให้"), 13, Ui.ZINC_500);
        rnpHint.setPadding(0, ui.dp(4), 0, 0);
        card.addView(rnpHint);

        final Runnable refreshCode = new Runnable() {
            @Override public void run() {
                final int c = catId[0], y = year[0];
                call(r, new Job() {
                    @Override public JSONObject run() throws Exception {
                        return api.get("/api/app/rnp-code?category_id=" + c + "&year=" + y);
                    }
                }, new Done() {
                    @Override public void ok(JSONObject res) {
                        if (c != catId[0] || y != year[0]) return; // picked again meanwhile
                        rnpHint.setText(res.optString("hint"));
                        String now = rnp.getText().toString().trim();
                        String code = res.optString("code", "");
                        if (now.isEmpty() || now.equalsIgnoreCase(auto[0])) {
                            rnp.setText(code);
                            auto[0] = code;
                        }
                    }
                });
            }
        };
        catPick.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                choose(I18n.t("หมวดหมู่"), cats, new Picked() {
                    @Override public void picked(int id, String label) { catId[0] = id; catPick.setText(label + "  ▾"); refreshCode.run(); }
                });
            }
        });
        yearPick.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                JSONArray ys = new JSONArray();
                for (int i = 0; years != null && i < years.length(); i++) ys.put(obj("id", years.optInt(i), "label", String.valueOf(years.optInt(i))));
                choose(I18n.t("ปีที่จัดทำ (ค.ศ.)"), ys, new Picked() {
                    @Override public void picked(int id, String label) { year[0] = id; yearPick.setText(label + "  ▾"); refreshCode.run(); }
                });
            }
        });

        final EditText serial = input("", false);
        field(card, I18n.t("หมายเลขซีเรียล"), serial);

        final TextView locPick = pickerField(I18n.t("— ไม่ระบุ —"));
        field(card, I18n.t("สถานที่"), locPick);
        locPick.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                choose(I18n.t("สถานที่"), locs, new Picked() {
                    @Override public void picked(int id, String label) { locId[0] = id; locPick.setText(label + "  ▾"); }
                });
            }
        });

        final TextView holderPick = pickerField(I18n.t("— ไม่ระบุ —"));
        field(card, I18n.t("ผู้ถือครอง"), holderPick);
        holderPick.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                pickPerson(r, false, true, new Picked() {
                    @Override public void picked(int id, String label) { holderId[0] = id; holderPick.setText(label + "  ▾"); }
                });
            }
        });

        final EditText desc = input("", true);
        field(card, I18n.t("รายละเอียด"), desc);
        p.addView(card, ui.below(16));

        final TextView save = ui.button("💾 " + I18n.t("บันทึก"), Ui.PRIMARY, null);
        save.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                final String t = title.getText().toString().trim();
                if (t.isEmpty()) { title.setError(I18n.t("กรุณาระบุชื่อทรัพย์สิน")); title.requestFocus(); return; }
                hideKeyboard();
                save.setEnabled(false);
                final JSONObject body = obj(
                        "title", t, "category_id", catId[0], "year", year[0],
                        "rnp_code", rnp.getText().toString().trim(), "rnp_auto", auto[0],
                        "location_id", locId[0], "holder_id", holderId[0],
                        "serial_number", serial.getText().toString().trim(), "description", desc.getText().toString().trim());
                io.execute(new Runnable() {
                    @Override public void run() {
                        JSONObject res = null; Exception err = null;
                        try { res = api.post("/api/app/assets", body); } catch (Exception e) { err = e; }
                        final JSONObject ok = res; final Exception e = err;
                        main.post(new Runnable() {
                            @Override public void run() {
                                if (isFinishing()) return;
                                save.setEnabled(true);
                                if (e != null) {
                                    if (e instanceof Api.HttpError && ((Api.HttpError) e).signedOut()) { signedOut(e.getMessage()); return; }
                                    showError(r, message(e));
                                    return;
                                }
                                // Open the new asset in place of this form; every other screen reloads.
                                for (Route x : stack) x.dirty = true;
                                stack.remove(r);
                                Route a = new Route("asset");
                                a.id = ok.optInt("id");
                                a.flash = ok.optString("message"); a.flashOk = true;
                                go(a);
                            }
                        });
                    }
                });
            }
        });
        p.addView(save, Ui.lp(Ui.MATCH, Ui.WRAP));
    }

    /** A labelled form row inside a card. */
    private void field(LinearLayout card, String label, View input) {
        TextView l = ui.bold(label, 14, Ui.ZINC_700);
        l.setPadding(0, ui.dp(12), 0, ui.dp(6));
        card.addView(l);
        card.addView(input, Ui.lp(Ui.MATCH, Ui.WRAP));
    }

    /** A short list to pick one from ({id, label} items), e.g. categories, years, locations. */
    private void choose(String title, final JSONArray items, final Picked picked) {
        if (items == null || items.length() == 0) return;
        String[] labels = new String[items.length()];
        for (int i = 0; i < items.length(); i++) labels[i] = items.optJSONObject(i).optString("label");
        new AlertDialog.Builder(this).setTitle(title).setItems(labels, new DialogInterface.OnClickListener() {
            @Override public void onClick(DialogInterface d, int which) {
                JSONObject o = items.optJSONObject(which);
                picked.picked(o.optInt("id"), o.optString("label"));
            }
        }).show();
    }

    // ------------------------------------------------------------------ ทรัพย์สิน: รายละเอียด

    private void renderAsset(final Route r, final JSONObject a) {
        LinearLayout p = page(r);
        backLink(p, I18n.t("ทรัพย์สิน"));

        LinearLayout head = ui.card();
        String image = a.isNull("image") ? null : a.optString("image");
        if (image != null) {
            ImageView iv = new ImageView(this);
            iv.setBackgroundColor(Ui.ZINC_50);
            iv.setAdjustViewBounds(true);
            iv.setMaxHeight(ui.dp(288));
            iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
            images.load(image, iv);
            head.addView(iv, Ui.lp(Ui.MATCH, ui.dp(240)));
        }
        LinearLayout top = ui.hbox();
        top.setGravity(Gravity.TOP);
        top.setPadding(ui.dp(16), ui.dp(16), ui.dp(16), ui.dp(16));
        if (image == null) {
            View th = ui.thumb(null, 56, images);
            top.addView(th);
        }
        LinearLayout col = ui.vbox();
        col.setPadding(image == null ? ui.dp(12) : 0, 0, 0, 0);
        col.addView(ui.mono(a.isNull("rnp_code") ? a.optString("code") : a.optString("rnp_code"), 13, Ui.ZINC_500));
        col.addView(ui.bold(a.optString("title"), 20, Ui.ZINC_900));
        LinearLayout st = ui.hbox();
        st.setPadding(0, ui.dp(6), 0, 0);
        st.addView(ui.badge(a.optString("status"), a.optString("status_label")));
        if (!a.isNull("custodian_text")) {
            TextView by = ui.text(a.optString("custodian_text"), 13, Ui.ZINC_600);
            by.setPadding(ui.dp(8), 0, 0, 0);
            st.addView(by);
        }
        col.addView(st);
        top.addView(col, Ui.weight(1));
        head.addView(top);
        if (!a.isNull("description") && !a.optString("description").isEmpty()) {
            head.addView(ui.divider());
            TextView d = ui.text(a.optString("description"), 14, Ui.ZINC_700);
            d.setPadding(ui.dp(16), ui.dp(12), ui.dp(16), ui.dp(12));
            head.addView(d);
        }
        p.addView(head, ui.below(16));

        // รายละเอียด
        LinearLayout det = ui.section(I18n.t("รายละเอียด"), null, true);
        JSONArray details = a.optJSONArray("details");
        for (int i = 0; details != null && i < details.length(); i++) {
            JSONObject d = details.optJSONObject(i);
            LinearLayout row = ui.hbox();
            row.setPadding(ui.dp(16), ui.dp(12), ui.dp(16), ui.dp(12));
            row.addView(ui.text(d.optString("label"), 14, Ui.ZINC_500));
            String value = d.optString("value");
            TextView v = d.optBoolean("mono") ? ui.mono(value, 14, Ui.ZINC_900) : ui.text(value, 14, Ui.ZINC_900);
            if (d.has("color")) v.setText("● " + value);
            v.setGravity(Gravity.END);
            LinearLayout.LayoutParams vp = Ui.weight(1);
            vp.leftMargin = ui.dp(16);
            row.addView(v, vp);
            if (d.has("color")) {
                try {
                    android.text.SpannableString s = new android.text.SpannableString(v.getText());
                    s.setSpan(new android.text.style.ForegroundColorSpan(Color.parseColor(d.optString("color"))), 0, 1, 0);
                    v.setText(s);
                } catch (Exception ignored) {}
            }
            ui.addRow(Ui.body(det), row);
        }
        p.addView(det, ui.below(16));

        // เพิ่มบันทึก
        LinearLayout noteSec = ui.section(I18n.t("เพิ่มบันทึก"), null, false);
        final EditText note = input(I18n.t("เพิ่มบันทึก เช่น ส่งซ่อม, ตรวจสภาพแล้ว..."), true);
        Ui.body(noteSec).addView(note, Ui.lp(Ui.MATCH, Ui.WRAP));
        Ui.body(noteSec).addView(ui.button("📝 " + I18n.t("บันทึก"), Ui.PRIMARY, new View.OnClickListener() {
            @Override public void onClick(View v) {
                String text = note.getText().toString().trim();
                if (text.isEmpty()) { note.requestFocus(); return; }
                hideKeyboard();
                post(r, "/api/app/assets/" + r.id, obj("action", "note", "note", text));
            }
        }), topMargin(8));
        p.addView(noteSec, ui.below(16));

        // ผู้ถือครอง
        LinearLayout holderSec = ui.section(I18n.t("ผู้ถือครอง"), null, false);
        final int[] holderId = {a.isNull("holder_id") ? 0 : a.optInt("holder_id")};
        String current = a.isNull("holder_label") ? I18n.t("— ไม่ระบุ —") : a.optString("holder_label");
        final TextView holderPick = pickerField(current);
        holderPick.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                pickPerson(r, false, true, new Picked() {
                    @Override public void picked(int id, String label) { holderId[0] = id; holderPick.setText(label + "  ▾"); }
                });
            }
        });
        Ui.body(holderSec).addView(holderPick, Ui.lp(Ui.MATCH, Ui.WRAP));
        Ui.body(holderSec).addView(ui.button(I18n.t("บันทึกผู้ถือครอง"), Ui.SECONDARY, new View.OnClickListener() {
            @Override public void onClick(View v) {
                post(r, "/api/app/assets/" + r.id, obj("action", "holder", "holder_id", holderId[0] == 0 ? JSONObject.NULL : (Object) holderId[0]));
            }
        }), topMargin(8));
        p.addView(holderSec, ui.below(16));

        // ผู้ดูแล (Custody)
        LinearLayout cus = ui.section(I18n.t("ผู้ดูแล (Custody)"), null, false);
        JSONObject c = a.optJSONObject("custody");
        String mode = c == null ? "info" : c.optString("mode");
        if (mode.equals("assign")) {
            final int[] memberId = {0};
            final TextView pick = pickerField(I18n.t("เลือกจากรายชื่อผู้ดูแล"));
            pick.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    pickPerson(r, true, false, new Picked() {
                        @Override public void picked(int id, String label) { memberId[0] = id; pick.setText(label + "  ▾"); }
                    });
                }
            });
            Ui.body(cus).addView(pick, Ui.lp(Ui.MATCH, Ui.WRAP));
            Ui.body(cus).addView(ui.button("🙋 " + I18n.t("มอบหมายให้ดูแล"), Ui.PRIMARY, new View.OnClickListener() {
                @Override public void onClick(View v) {
                    if (memberId[0] == 0) { Toast.makeText(MainActivity.this, I18n.t("กรุณาเลือกจากรายชื่อ"), Toast.LENGTH_SHORT).show(); return; }
                    post(r, "/api/app/assets/" + r.id, obj("action", "custody", "member_id", memberId[0]));
                }
            }), topMargin(8));
        } else if (mode.equals("release")) {
            Ui.body(cus).addView(ui.text(c.optString("text"), 14, Ui.ZINC_800));
            Ui.body(cus).addView(ui.button("↩️ " + I18n.t("รับคืน"), Ui.PRIMARY, new View.OnClickListener() {
                @Override public void onClick(View v) { post(r, "/api/app/assets/" + r.id, obj("action", "release")); }
            }), topMargin(12));
        } else {
            Ui.body(cus).addView(ui.text(c == null ? "-" : c.optString("text"), 14, Ui.ZINC_600));
        }
        p.addView(cus, ui.below(16));

        // การจองที่เกี่ยวข้อง
        JSONArray bk = a.optJSONArray("bookings");
        if (bk != null && bk.length() > 0) {
            LinearLayout bs = ui.section(I18n.t("การจองที่เกี่ยวข้อง"), null, true);
            bookingList(Ui.body(bs), bk, "");
            p.addView(bs, ui.below(16));
        }

        // บันทึกและประวัติ
        LinearLayout hist = ui.section(I18n.t("บันทึกและประวัติ"), null, false);
        JSONArray h = a.optJSONArray("activity");
        for (int i = 0; h != null && i < h.length(); i++) Ui.body(hist).addView(historyItem(h.optJSONObject(i), i == h.length() - 1));
        if (a.optBoolean("more_history")) {
            Ui.body(hist).addView(ui.button(I18n.t("ดูประวัติทั้งหมด"), Ui.SECONDARY, new View.OnClickListener() {
                @Override public void onClick(View v) { r.allHistory = true; load(r); }
            }), topMargin(12));
        }
        p.addView(hist, ui.below(16));

        LinearLayout two = ui.hbox();
        LinearLayout.LayoutParams b1 = Ui.weight(1); b1.rightMargin = ui.dp(6);
        LinearLayout.LayoutParams b2 = Ui.weight(1); b2.leftMargin = ui.dp(6);
        two.addView(ui.button("📅 " + I18n.t("จอง"), Ui.SECONDARY, new View.OnClickListener() {
            @Override public void onClick(View v) { openWeb("/bookings/new?asset=" + r.id); }
        }), b1);
        two.addView(ui.button("✏️ " + I18n.t("แก้ไข"), Ui.SECONDARY, new View.OnClickListener() {
            @Override public void onClick(View v) { openWeb("/assets/" + r.id + "/edit"); }
        }), b2);
        p.addView(two, ui.below(8));
        TextView full = ui.text(I18n.t("เปิดในเวอร์ชันเต็ม"), 14, Ui.ZINC_500);
        full.setPaintFlags(full.getPaintFlags() | android.graphics.Paint.UNDERLINE_TEXT_FLAG);
        full.setGravity(Gravity.CENTER);
        full.setPadding(0, ui.dp(10), 0, ui.dp(10));
        full.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { openWeb("/assets/" + r.id); } });
        p.addView(full, Ui.lp(Ui.MATCH, Ui.WRAP));
    }

    private View historyItem(JSONObject x, boolean last) {
        LinearLayout row = ui.hbox();
        row.setGravity(Gravity.TOP);
        FrameLayout rail = new FrameLayout(this);
        View line = new View(this);
        line.setBackgroundColor(Ui.ZINC_200);
        rail.addView(line, new FrameLayout.LayoutParams(Math.max(1, ui.dp(1)), last ? ui.dp(12) : Ui.MATCH, Gravity.CENTER_HORIZONTAL));
        TextView icon = ui.text(x.optString("icon"), 12, Ui.ZINC_900);
        icon.setGravity(Gravity.CENTER);
        icon.setBackground(Ui.round(Color.WHITE, ui.dp(12), Ui.ZINC_200, ui.dp(1)));
        rail.addView(icon, new FrameLayout.LayoutParams(ui.dp(24), ui.dp(24), Gravity.TOP | Gravity.CENTER_HORIZONTAL));
        row.addView(rail, Ui.lp(ui.dp(24), Ui.MATCH));
        LinearLayout col = ui.vbox();
        col.setPadding(ui.dp(12), ui.dp(2), 0, ui.dp(16));
        TextView m = ui.text(x.optString("message"), 14, Ui.ZINC_900);
        if ("note".equals(x.optString("type"))) {
            m.setPadding(ui.dp(12), ui.dp(8), ui.dp(12), ui.dp(8));
            m.setBackground(Ui.round(Ui.AMBER_50, ui.dp(8), 0, 0));
        }
        col.addView(m);
        TextView meta = ui.text(x.optString("actor") + " · " + x.optString("at"), 12, Ui.ZINC_400);
        meta.setPadding(0, ui.dp(2), 0, 0);
        col.addView(meta);
        row.addView(col, Ui.weight(1));
        return row;
    }

    private TextView pickerField(String label) {
        TextView t = ui.text(label + "  ▾", 16, Ui.ZINC_900);
        t.setMinHeight(ui.dp(50));
        t.setGravity(Gravity.CENTER_VERTICAL);
        t.setPadding(ui.dp(12), ui.dp(8), ui.dp(12), ui.dp(8));
        t.setBackground(Ui.round(Color.WHITE, ui.dp(8), Ui.ZINC_300, ui.dp(1)));
        return t;
    }

    private interface Picked { void picked(int id, String label); }

    /** Searchable list of people (type any part of a name or employee ID), like the web's PersonPicker. */
    private void pickPerson(final Route r, final boolean custodians, final boolean allowNone, final Picked picked) {
        call(r, new Job() {
            @Override public JSONObject run() throws Exception { return api.get("/api/app/members" + (custodians ? "?custodians=1" : "")); }
        }, new Done() {
            @Override public void ok(JSONObject j) {
                JSONArray items = j.optJSONArray("items");
                final List<Integer> ids = new ArrayList<Integer>();
                final List<String> labels = new ArrayList<String>();
                if (allowNone) { ids.add(0); labels.add(I18n.t("— ไม่ระบุ —")); }
                for (int i = 0; items != null && i < items.length(); i++) {
                    ids.add(items.optJSONObject(i).optInt("id"));
                    labels.add(items.optJSONObject(i).optString("label"));
                }
                final Dialog d = new Dialog(MainActivity.this);
                d.requestWindowFeature(Window.FEATURE_NO_TITLE);
                LinearLayout box = ui.vbox();
                box.setPadding(ui.dp(16), ui.dp(16), ui.dp(16), ui.dp(8));
                box.setBackground(Ui.round(Color.WHITE, ui.dp(12), 0, 0));
                final EditText q = input(I18n.t("พิมพ์ชื่อหรือรหัสพนักงานเพื่อค้นหา"), false);
                box.addView(q, ui.below(8));
                final List<Integer> shownIds = new ArrayList<Integer>(ids);
                final ArrayAdapter<String> ad = new ArrayAdapter<String>(MainActivity.this, android.R.layout.simple_list_item_1, new ArrayList<String>(labels));
                ListView lv = new ListView(MainActivity.this);
                lv.setAdapter(ad);
                box.addView(lv, Ui.lp(Ui.MATCH, ui.dp(380)));
                final TextView none = ui.text("", 14, Ui.ZINC_500);
                none.setPadding(0, ui.dp(8), 0, ui.dp(8));
                box.addView(none);
                q.addTextChangedListener(new TextWatcher() {
                    @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
                    @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}
                    @Override public void afterTextChanged(Editable s) {
                        String[] words = s.toString().toLowerCase().trim().split("\\s+");
                        ad.clear(); shownIds.clear();
                        for (int i = 0; i < labels.size(); i++) {
                            String l = labels.get(i).toLowerCase();
                            boolean ok = true;
                            for (String w : words) if (!w.isEmpty() && !l.contains(w)) { ok = false; break; }
                            if (ok) { ad.add(labels.get(i)); shownIds.add(ids.get(i)); }
                        }
                        none.setText(shownIds.isEmpty() ? I18n.t("ไม่พบรายชื่อที่ตรงกับ \"{q}\"").replace("{q}", s.toString().trim()) : "");
                    }
                });
                lv.setOnItemClickListener(new AdapterView.OnItemClickListener() {
                    @Override public void onItemClick(AdapterView<?> parent, View view, int pos, long id) {
                        picked.picked(shownIds.get(pos), ad.getItem(pos));
                        d.dismiss();
                    }
                });
                d.setContentView(box);
                if (d.getWindow() != null) {
                    d.getWindow().setBackgroundDrawableResource(android.R.color.transparent);
                    d.getWindow().setLayout(getResources().getDisplayMetrics().widthPixels - ui.dp(32), ViewGroup.LayoutParams.WRAP_CONTENT);
                }
                d.show();
            }
        });
    }

    private static JSONObject obj(Object... kv) {
        JSONObject o = new JSONObject();
        try { for (int i = 0; i + 1 < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]); } catch (Exception ignored) {}
        return o;
    }

    // ------------------------------------------------------------------ สแกน

    // Handhelds are the main use: their scanner types the code into the focused box and presses
    // Enter, so scan pages open on the code box (no camera, no keyboard popping up). Phones without
    // a scanner tap the camera icon at the end of the box to scan with the camera instead.

    private void renderScan(final Route r) {
        stopScanner();
        LinearLayout p = page(r);
        title(p, I18n.t("สแกน QR"), I18n.t("สแกนบาร์โค้ด/QR ด้วยเครื่อง handheld หรือพิมพ์รหัส แตะไอคอนกล้องเพื่อสแกนด้วยกล้อง"));
        scanBox(p, I18n.t("ค้นหาด้วยรหัสหรือ S/N"),
                I18n.t("รหัส RNP, รหัสในระบบ หรือ S/N เช่น RNP-IT-2026-01-0001, SAM-0001"),
                I18n.t("พิมพ์ได้ทั้งรหัสทรัพย์สิน RNP, รหัสในระบบ (SAM-xxxx) และหมายเลขซีเรียล (S/N) ไม่ต้องสนใจตัวพิมพ์เล็กใหญ่"),
                I18n.t("เปิดดู"), true, r.camera, new CodeHandler() {
                    @Override public void handle(String text, TextView status) { lookup(r, text, status); }
                });
    }

    private interface CodeHandler { void handle(String text, TextView status); }

    /**
     * Adds the scan card to `p`: a focused code box with the camera icon inside its right end, and
     * the camera under it once the icon is tapped. A typed / handheld-scanned code (Enter) and a
     * camera scan both go to `h`. `cameraOpen[0]` remembers the camera being open, so coming back
     * to the page opens it again.
     */
    private EditText scanBox(LinearLayout p, String heading, String hint, String help, String action, boolean caps,
                             final boolean[] cameraOpen, final CodeHandler h) {
        LinearLayout form = ui.card();
        form.setPadding(ui.dp(16), ui.dp(16), ui.dp(16), ui.dp(16));
        form.addView(ui.bold(heading, 16, Ui.ZINC_900), ui.below(12));
        LinearLayout box = ui.hbox();
        box.setBackground(Ui.round(Color.WHITE, ui.dp(8), Ui.ZINC_300, ui.dp(1)));
        final EditText code = input(hint, false);
        code.setBackground(null);
        code.setTypeface(Typeface.MONOSPACE);
        code.setImeOptions(EditorInfo.IME_ACTION_GO);
        code.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
                | (caps ? InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS : InputType.TYPE_TEXT_VARIATION_URI));
        code.setSelectAllOnFocus(true);
        box.addView(code, Ui.weight(1));
        final TextView camBtn = ui.text("📷", 22, Ui.ZINC_700);
        camBtn.setGravity(Gravity.CENTER);
        camBtn.setContentDescription(I18n.t("เปิดกล้องเพื่อสแกน"));
        LinearLayout.LayoutParams cl = Ui.lp(ui.dp(48), ui.dp(48));
        cl.rightMargin = ui.dp(2);
        box.addView(camBtn, cl);
        form.addView(box, ui.below(8));
        final TextView status = ui.text("", 14, Ui.AMBER_700);
        form.addView(status, ui.below(4));
        if (help != null) form.addView(ui.text(help, 12, Ui.ZINC_500), ui.below(12));

        final Runnable open = new Runnable() {
            @Override public void run() {
                String v = code.getText().toString().trim();
                if (v.isEmpty()) return;
                hideKeyboard();
                code.selectAll(); // the next scan replaces this code instead of adding to it
                h.handle(v, status);
            }
        };
        code.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            @Override public boolean onEditorAction(TextView v, int id, KeyEvent ev) {
                // A handheld's Enter arrives as a key down and a key up: open once, on the down.
                if (ev == null || ev.getAction() == KeyEvent.ACTION_DOWN) open.run();
                return true;
            }
        });
        form.addView(ui.button(action, Ui.PRIMARY, new View.OnClickListener() {
            @Override public void onClick(View v) { open.run(); }
        }), Ui.lp(Ui.MATCH, Ui.WRAP));
        p.addView(form, ui.below(16));

        final LinearLayout cam = ui.card();
        cam.setPadding(ui.dp(12), ui.dp(12), ui.dp(12), ui.dp(12));
        cam.setVisibility(View.GONE);
        p.addView(cam, ui.below(16));
        final Runnable showCamera = new Runnable() {
            @Override public void run() {
                stopScanner();
                cam.removeAllViews();
                scanner = new QrScanView(MainActivity.this);
                scanner.setBackground(Ui.round(Ui.ZINC_900, ui.dp(8), 0, 0));
                scanner.setClipToOutline(true);
                int side = getResources().getDisplayMetrics().widthPixels - ui.dp(32 + 24);
                cam.addView(scanner, Ui.lp(Ui.MATCH, side));
                LinearLayout.LayoutParams closeLp = Ui.lp(Ui.MATCH, Ui.WRAP);
                closeLp.topMargin = ui.dp(12);
                cam.addView(ui.button(I18n.t("ปิดกล้อง"), Ui.SECONDARY, new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        cameraOpen[0] = false;
                        stopScanner();
                        cam.removeAllViews();
                        cam.setVisibility(View.GONE);
                        camBtn.setTextColor(Ui.ZINC_700);
                        code.requestFocus();
                    }
                }), closeLp);
                cam.setVisibility(View.VISIBLE);
                camBtn.setTextColor(Ui.ORANGE_600);
                scanner.setListener(new QrScanView.Listener() {
                    @Override public void onQr(String text) { h.handle(text, status); }
                    @Override public void onCameraError() {
                        status.setText(I18n.t("ไม่สามารถเปิดกล้องได้ กรุณาอนุญาตการใช้กล้อง หรือพิมพ์รหัสด้านบน"));
                    }
                });
                startCamera(true);
            }
        };
        ui.tap(camBtn, new View.OnClickListener() {
            @Override public void onClick(View v) {
                hideKeyboard();
                if (scanner != null) return; // already open
                cameraOpen[0] = true;
                showCamera.run();
            }
        });
        if (cameraOpen[0]) showCamera.run();
        code.requestFocus();
        return code;
    }

    /** A scanned label or typed code: open the asset, or the list of matches; otherwise say so and keep scanning. */
    private void lookup(final Route r, final String text, final TextView status) {
        if (text.startsWith("rnpassets://pair")) {
            status.setText(I18n.t("แอปเชื่อมต่ออยู่แล้ว ถ้าจะเปลี่ยนบัญชี ให้ยกเลิกการเชื่อมต่อที่เมนู \"เพิ่มเติม\" ก่อน"));
            resumeScanSoon();
            return;
        }
        status.setText("…");
        io.execute(new Runnable() {
            @Override public void run() {
                JSONObject res = null; Exception err = null;
                try { res = api.get("/api/app/lookup?code=" + Api.enc(text)); } catch (Exception e) { err = e; }
                final JSONObject j = res; final Exception e = err;
                main.post(new Runnable() {
                    @Override public void run() {
                        if (current() != r) return;
                        if (e instanceof Api.HttpError && ((Api.HttpError) e).signedOut()) { signedOut(e.getMessage()); return; }
                        if (e != null) { status.setText("⚠️ " + message(e)); resumeScanSoon(); return; }
                        status.setText("");
                        if (j.has("id")) openAsset(j.optInt("id"));
                        else openAssets(j.optString("search"), "");
                    }
                });
            }
        });
    }

    private void resumeScanSoon() {
        main.postDelayed(new Runnable() { @Override public void run() { if (scanner != null) scanner.resume(); } }, 1800);
    }

    /** Starts the scanner's camera; asks for the permission only when `ask` (opening a scanner, not coming back to the app). */
    private void startCamera(boolean ask) {
        if (scanner == null) return;
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) { scanner.start(); return; }
        if (!ask || cameraAsked) return;
        cameraAsked = true;
        afterCameraGranted = new Runnable() { @Override public void run() { if (scanner != null) scanner.start(); } };
        requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
    }

    private void stopScanner() {
        if (scanner != null) { scanner.stop(); scanner = null; }
    }

    private void cameraError() {
        Toast.makeText(this, I18n.t("ไม่สามารถเปิดกล้องได้ กรุณาอนุญาตการใช้กล้อง"), Toast.LENGTH_LONG).show();
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] results) {
        if (req != REQ_CAMERA) return;
        Runnable next = afterCameraGranted;
        afterCameraGranted = null;
        cameraAsked = false; // the next time a scanner opens, ask again
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) { if (next != null) next.run(); }
        else cameraError();
    }

    // ------------------------------------------------------------------ การจอง

    private void renderBookings(final Route r, JSONObject j) {
        LinearLayout p = page(r);
        title(p, I18n.t("การจอง / ยืม-คืน"), j.optString("count_text"));
        r.status = j.optString("tab");
        chips(p, j.optJSONArray("tabs"), r.status, new ChipAction() {
            @Override public void pick(String key) { r.status = key; r.scroll = null; load(r); }
        });
        LinearLayout card = ui.card();
        bookingList(card, j.optJSONArray("items"), I18n.t("ไม่มีการจองในรายการนี้"));
        p.addView(card, ui.below(16));
        p.addView(ui.button("+ " + I18n.t("สร้างการจอง"), Ui.SECONDARY, new View.OnClickListener() {
            @Override public void onClick(View v) { openWeb("/bookings/new"); }
        }), Ui.lp(Ui.MATCH, Ui.WRAP));
    }

    private void renderBooking(final Route r, JSONObject b) {
        LinearLayout p = page(r);
        backLink(p, I18n.t("การจอง"));
        LinearLayout card = ui.card();
        card.setPadding(ui.dp(16), ui.dp(16), ui.dp(16), ui.dp(16));
        LinearLayout top = ui.hbox();
        top.setGravity(Gravity.TOP);
        top.addView(ui.bold(b.optString("name"), 20, Ui.ZINC_900), Ui.weight(1));
        LinearLayout.LayoutParams bl = Ui.lp(Ui.WRAP, Ui.WRAP);
        bl.leftMargin = ui.dp(12);
        top.addView(ui.badge(b.optString("status"), b.optString("status_label")), bl);
        card.addView(top, ui.below(12));
        card.addView(kv(I18n.t("ผู้ยืม:"), b.isNull("custodian") ? "-" : b.optString("custodian"), Ui.ZINC_900, true));
        if (!b.isNull("phone") && !b.optString("phone").isEmpty()) {
            final String phone = b.optString("phone");
            TextView ph = ui.text("📞 " + phone, 15, Ui.ORANGE_700);
            ph.setMinHeight(ui.dp(40));
            ph.setGravity(Gravity.CENTER_VERTICAL);
            ph.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    try { startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + phone))); } catch (Exception ignored) {}
                }
            });
            card.addView(ph);
        }
        card.addView(kv(I18n.t("เริ่ม"), b.optString("start"), Ui.ZINC_900, false));
        card.addView(kv(I18n.t("สิ้นสุด"), b.optString("end"), b.optBoolean("overdue") ? Ui.RED_700 : Ui.ZINC_900, b.optBoolean("overdue")));
        if (!b.isNull("notes") && !b.optString("notes").isEmpty()) {
            TextView n = ui.text(b.optString("notes"), 14, Ui.ZINC_700);
            n.setPadding(ui.dp(12), ui.dp(8), ui.dp(12), ui.dp(8));
            n.setBackground(Ui.round(Ui.ZINC_50, ui.dp(8), 0, 0));
            card.addView(n, topMargin(12));
        }
        LinearLayout steps = ui.hbox();
        JSONArray st = b.optJSONArray("steps");
        for (int i = 0; st != null && i < st.length(); i++) {
            JSONObject s = st.optJSONObject(i);
            boolean done = s.optBoolean("done");
            TextView t = ui.text(s.optString("label"), 11, done ? Color.WHITE : Ui.ZINC_500);
            t.setGravity(Gravity.CENTER);
            t.setSingleLine(true);
            t.setPadding(ui.dp(2), ui.dp(6), ui.dp(2), ui.dp(6));
            t.setBackground(Ui.round(done ? Ui.ORANGE_600 : Ui.ZINC_200, ui.dp(14), 0, 0));
            LinearLayout.LayoutParams lp = Ui.weight(1);
            lp.leftMargin = i > 0 ? ui.dp(2) : 0;
            lp.rightMargin = ui.dp(2);
            steps.addView(t, lp);
        }
        card.addView(steps, topMargin(16));
        p.addView(card, ui.below(16));

        JSONArray actions = b.optJSONArray("actions");
        for (int i = 0; actions != null && i < actions.length(); i++) {
            final JSONObject a = actions.optJSONObject(i);
            p.addView(ui.button(a.optString("label"), a.optBoolean("primary") ? Ui.PRIMARY : Ui.SECONDARY, new View.OnClickListener() {
                @Override public void onClick(View v) {
                    final Runnable doIt = new Runnable() {
                        @Override public void run() { post(r, "/api/app/bookings/" + r.id, obj("action", a.optString("action"))); }
                    };
                    if (a.optString("action").equals("cancel")) {
                        new AlertDialog.Builder(MainActivity.this).setMessage(a.optString("label") + "?")
                                .setPositiveButton(I18n.t("ยืนยัน"), new DialogInterface.OnClickListener() {
                                    @Override public void onClick(DialogInterface d, int w) { doIt.run(); }
                                }).setNegativeButton(I18n.t("ยกเลิก"), null).show();
                    } else doIt.run();
                }
            }), ui.below(8));
        }

        LinearLayout as = ui.section(b.optString("assets_title"), null, true);
        JSONArray items = b.optJSONArray("assets");
        if (items == null || items.length() == 0) Ui.body(as).addView(ui.empty(I18n.t("ยังไม่มีทรัพย์สินในการจองนี้")));
        else assetList(Ui.body(as), items);
        p.addView(as, topMargin(8));
        TextView full = ui.text(I18n.t("แก้ไขรายการในเวอร์ชันเต็ม"), 14, Ui.ZINC_500);
        full.setPaintFlags(full.getPaintFlags() | android.graphics.Paint.UNDERLINE_TEXT_FLAG);
        full.setGravity(Gravity.CENTER);
        full.setPadding(0, ui.dp(16), 0, ui.dp(10));
        full.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { openWeb("/bookings/" + r.id); } });
        p.addView(full, Ui.lp(Ui.MATCH, Ui.WRAP));
    }

    private View kv(String k, String v, int color, boolean strong) {
        LinearLayout row = ui.hbox();
        row.setPadding(0, ui.dp(3), 0, ui.dp(3));
        row.addView(ui.text(k, 14, Ui.ZINC_500));
        TextView val = strong ? ui.bold(v, 14, color) : ui.text(v, 14, color);
        val.setPadding(ui.dp(8), 0, 0, 0);
        row.addView(val, Ui.weight(1));
        return row;
    }

    // ------------------------------------------------------------------ เพิ่มเติม

    private static final String[][] FULL = {
            {"/assets/new", "➕", "เพิ่มทรัพย์สิน"},
            {"/bookings/new", "📅", "สร้างการจอง"},
            {"/services", "🧾", "ค่าบริการ"},
            {"/members", "👥", "ผู้ถือครอง@@plural"},
            {"/locations", "📍", "สถานที่@@plural"},
            {"/", "🖥️", "เปิดเวอร์ชันเต็ม"},
    };

    private void renderMore(final Route r) {
        LinearLayout p = page(r);
        title(p, I18n.t("เพิ่มเติม"), null);
        LinearLayout me = ui.card();
        LinearLayout row = ui.hbox();
        row.setPadding(ui.dp(16), ui.dp(16), ui.dp(16), ui.dp(16));
        String name = prefs.getString("name", "");
        TextView av = ui.bold(name.isEmpty() ? "?" : name.substring(0, 1), 18, Ui.ORANGE_700);
        av.setGravity(Gravity.CENTER);
        av.setBackground(Ui.round(Ui.ORANGE_100, ui.dp(24), 0, 0));
        row.addView(av, Ui.lp(ui.dp(48), ui.dp(48)));
        LinearLayout col = ui.vbox();
        col.setPadding(ui.dp(12), 0, 0, 0);
        col.addView(Ui.oneLine(ui.bold(name, 16, Ui.ZINC_900)));
        col.addView(Ui.oneLine(ui.text(prefs.getString("role", "") + " · " + prefs.getString("email", ""), 12, Ui.ZINC_500)));
        row.addView(col, Ui.weight(1));
        me.addView(row);
        p.addView(me, ui.below(16));

        LinearLayout lang = ui.card();
        LinearLayout lrow = ui.hbox();
        lrow.setPadding(ui.dp(16), ui.dp(12), ui.dp(16), ui.dp(12));
        lrow.addView(ui.text("🌐 " + I18n.t("ภาษา"), 14, Ui.ZINC_900), Ui.weight(1));
        lrow.addView(langSwitch(new Runnable() { @Override public void run() { relabel(); } }));
        lang.addView(lrow);
        p.addView(lang, ui.below(16));

        LinearLayout full = ui.section(I18n.t("เวอร์ชันเต็ม"), null, true);
        for (final String[] f : FULL) {
            LinearLayout item = ui.hbox();
            item.setMinimumHeight(ui.dp(56));
            item.setPadding(ui.dp(16), 0, ui.dp(16), 0);
            item.addView(ui.text(f[1], 18, Ui.ZINC_900));
            TextView label = ui.text(I18n.t(f[2]), 15, Ui.ZINC_900);
            label.setPadding(ui.dp(12), 0, 0, 0);
            item.addView(label, Ui.weight(1));
            item.addView(ui.text("›", 18, Ui.ZINC_300));
            ui.tap(item, new View.OnClickListener() { @Override public void onClick(View v) { openWeb(f[0]); } });
            ui.addRow(Ui.body(full), item);
        }
        p.addView(full, ui.below(16));

        p.addView(ui.button(I18n.t("ยกเลิกการเชื่อมต่อ (ออกจากระบบ)"), Ui.DANGER, new View.OnClickListener() {
            @Override public void onClick(View v) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(I18n.t("ออกจากระบบและยกเลิกการเชื่อมต่อมือถือเครื่องนี้? ต้องสแกน QR จากหน้าเว็บอีกครั้งเพื่อเข้าใช้งาน"))
                        .setPositiveButton(I18n.t("ออกจากระบบ"), new DialogInterface.OnClickListener() {
                            @Override public void onClick(DialogInterface d, int w) { logout(); }
                        })
                        .setNegativeButton(I18n.t("ยกเลิก"), null).show();
            }
        }), ui.below(16));
        TextView foot = ui.text("RNP Assets v" + BuildInfo.VERSION + " · " + api.base().replace("https://", ""), 12, Ui.ZINC_400);
        foot.setGravity(Gravity.CENTER);
        p.addView(foot, Ui.lp(Ui.MATCH, Ui.WRAP));
    }

    private void logout() {
        io.execute(new Runnable() {
            @Override public void run() {
                try { api.post("/api/app/logout", new JSONObject()); } catch (Exception ignored) {}
                main.post(new Runnable() { @Override public void run() { signedOut(null); } });
            }
        });
    }
}
