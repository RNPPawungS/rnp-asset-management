package th.co.rnpexpress.assets;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * Building blocks of the app's screens, styled after the /mobile web pages (Tailwind zinc + orange):
 * white rounded cards on a light grey page, full-width tappable rows, pill-shaped status badges.
 */
final class Ui {
    // Tailwind colours used by the web pages
    static final int ORANGE_50 = 0xFFFFF7ED, ORANGE_100 = 0xFFFFEDD5, ORANGE_600 = 0xFFEA580C, ORANGE_700 = 0xFFC2410C, ORANGE_800 = 0xFF9A3412;
    static final int ZINC_50 = 0xFFFAFAFA, ZINC_100 = 0xFFF4F4F5, ZINC_200 = 0xFFE4E4E7, ZINC_300 = 0xFFD4D4D8, ZINC_400 = 0xFFA1A1AA,
            ZINC_500 = 0xFF71717A, ZINC_600 = 0xFF52525B, ZINC_700 = 0xFF3F3F46, ZINC_800 = 0xFF27272A, ZINC_900 = 0xFF18181B;
    static final int EMERALD_100 = 0xFFD1FAE5, EMERALD_700 = 0xFF047857, EMERALD_800 = 0xFF065F46;
    static final int SKY_100 = 0xFFE0F2FE, SKY_800 = 0xFF075985;
    static final int AMBER_50 = 0xFFFFFBEB, AMBER_100 = 0xFFFEF3C7, AMBER_700 = 0xFFB45309, AMBER_800 = 0xFF92400E;
    static final int INDIGO_100 = 0xFFE0E7FF, INDIGO_800 = 0xFF3730A3;
    static final int RED_50 = 0xFFFEF2F2, RED_100 = 0xFFFEE2E2, RED_200 = 0xFFFECACA, RED_700 = 0xFFB91C1C, RED_800 = 0xFF991B1B;

    static final int MATCH = ViewGroup.LayoutParams.MATCH_PARENT, WRAP = ViewGroup.LayoutParams.WRAP_CONTENT;

    private final Context c;
    private final float density;

    Ui(Context c) {
        this.c = c;
        density = c.getResources().getDisplayMetrics().density;
    }

    int dp(float v) { return Math.round(v * density); }

    static GradientDrawable round(int fill, float radiusPx, int strokeColor, int strokePx) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill);
        g.setCornerRadius(radiusPx);
        if (strokePx > 0) g.setStroke(strokePx, strokeColor);
        return g;
    }

    /** Background that shows the web's active:bg-orange-50 when pressed. */
    Drawable pressable(Drawable content) {
        GradientDrawable mask = null;
        if (content == null) { mask = new GradientDrawable(); mask.setColor(Color.WHITE); }
        return new RippleDrawable(ColorStateList.valueOf(ORANGE_100), content, mask);
    }

    void tap(View v, View.OnClickListener l) {
        v.setOnClickListener(l);
        v.setClickable(true);
        v.setBackground(pressable(v.getBackground()));
    }

    TextView text(CharSequence s, float sp, int color) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setLineSpacing(0, 1.1f);
        return t;
    }

    TextView bold(CharSequence s, float sp, int color) {
        TextView t = text(s, sp, color);
        t.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return t;
    }

    TextView mono(CharSequence s, float sp, int color) {
        TextView t = text(s, sp, color);
        t.setTypeface(Typeface.MONOSPACE);
        return t;
    }

    static TextView oneLine(TextView t) {
        t.setSingleLine(true);
        t.setEllipsize(TextUtils.TruncateAt.END);
        return t;
    }

    LinearLayout vbox() {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    LinearLayout hbox() {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }

    static LinearLayout.LayoutParams lp(int w, int h) { return new LinearLayout.LayoutParams(w, h); }

    static LinearLayout.LayoutParams weight(float w) { return new LinearLayout.LayoutParams(0, WRAP, w); }

    LinearLayout.LayoutParams below(int bottomDp) {
        LinearLayout.LayoutParams p = lp(MATCH, WRAP);
        p.bottomMargin = dp(bottomDp);
        return p;
    }

    /** The web's .card: white, rounded-xl, zinc-200 border. */
    LinearLayout card() {
        LinearLayout l = vbox();
        l.setBackground(round(Color.WHITE, dp(12), ZINC_200, dp(1)));
        l.setClipToOutline(true);
        l.setElevation(dp(0.5f));
        return l;
    }

    /** A card with a title bar (and optional action on the right); returns the card, body is its last child. */
    LinearLayout section(String title, View action, boolean flush) {
        LinearLayout card = card();
        if (title != null) {
            LinearLayout head = hbox();
            head.setPadding(dp(16), dp(12), dp(16), dp(12));
            head.addView(bold(title, 16, ZINC_900), weight(1));
            if (action != null) head.addView(action);
            card.addView(head);
            card.addView(divider());
        }
        LinearLayout body = vbox();
        if (!flush) body.setPadding(dp(16), dp(16), dp(16), dp(16));
        card.addView(body, lp(MATCH, WRAP));
        return card;
    }

    static LinearLayout body(LinearLayout section) { return (LinearLayout) section.getChildAt(section.getChildCount() - 1); }

    View divider() {
        View v = new View(c);
        v.setBackgroundColor(ZINC_100);
        v.setLayoutParams(lp(MATCH, Math.max(1, dp(1))));
        return v;
    }

    /** Adds rows to a list body with dividers between them. */
    void addRow(LinearLayout list, View row) {
        if (list.getChildCount() > 0) list.addView(divider());
        list.addView(row, lp(MATCH, WRAP));
    }

    TextView link(String s) {
        TextView t = text(s, 14, ORANGE_700);
        t.setPadding(dp(4), dp(4), dp(4), dp(4));
        return t;
    }

    TextView empty(String s) {
        TextView t = text(s, 14, ZINC_500);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(16), dp(32), dp(16), dp(32));
        return t;
    }

    static final int PRIMARY = 0, SECONDARY = 1, DANGER = 2;

    TextView button(String label, int kind, View.OnClickListener l) {
        TextView b = bold(label, 16, kind == PRIMARY ? Color.WHITE : kind == DANGER ? RED_700 : ZINC_800);
        b.setGravity(Gravity.CENTER);
        b.setMinHeight(dp(50));
        b.setPadding(dp(14), dp(10), dp(14), dp(10));
        b.setBackground(kind == PRIMARY ? round(ORANGE_600, dp(8), 0, 0)
                : round(Color.WHITE, dp(8), kind == DANGER ? RED_200 : ZINC_300, dp(1)));
        b.setOnClickListener(l);
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(kind == PRIMARY ? ORANGE_700 : ZINC_100), b.getBackground(), null));
        return b;
    }

    /** Status filter pill (the web's rounded-full chips). */
    TextView chip(String label, boolean active, View.OnClickListener l) {
        TextView t = text(label, 14, active ? Color.WHITE : ZINC_700);
        if (active) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        t.setGravity(Gravity.CENTER);
        t.setMinHeight(dp(40));
        t.setPadding(dp(16), 0, dp(16), 0);
        t.setBackground(round(active ? ORANGE_600 : Color.WHITE, dp(20), active ? ORANGE_600 : ZINC_300, dp(1)));
        t.setOnClickListener(l);
        return t;
    }

    /** Asset / booking status pill with the web's colours. */
    TextView badge(String status, String label) {
        int bg = ZINC_100, fg = ZINC_700;
        if ("available".equals(status) || "completed".equals(status)) { bg = EMERALD_100; fg = EMERALD_800; }
        else if ("in_custody".equals(status)) { bg = SKY_100; fg = SKY_800; }
        else if ("checked_out".equals(status) || "ongoing".equals(status)) { bg = AMBER_100; fg = AMBER_800; }
        else if ("maintenance".equals(status)) { bg = ORANGE_100; fg = ORANGE_800; }
        else if ("retired".equals(status) || "cancelled".equals(status)) { bg = ZINC_200; fg = ZINC_700; }
        else if ("reserved".equals(status)) { bg = INDIGO_100; fg = INDIGO_800; }
        else if ("overdue".equals(status)) { bg = RED_100; fg = RED_800; }
        TextView t = bold(label, 12, fg);
        t.setSingleLine(true);
        t.setPadding(dp(10), dp(2), dp(10), dp(2));
        t.setBackground(round(bg, dp(12), 0, 0));
        return t;
    }

    /** 📦 placeholder, or the asset's photo when it has one. */
    View thumb(String image, int sizeDp, Images images) {
        FrameLayout f = new FrameLayout(c);
        f.setBackground(round(ZINC_100, dp(8), 0, 0));
        f.setClipToOutline(true);
        TextView ph = text("📦", sizeDp / 2.5f, ZINC_400);
        ph.setGravity(Gravity.CENTER);
        f.addView(ph, new FrameLayout.LayoutParams(MATCH, MATCH));
        if (image != null && !image.isEmpty()) {
            ImageView iv = new ImageView(c);
            iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
            f.addView(iv, new FrameLayout.LayoutParams(MATCH, MATCH));
            images.load(image, iv);
        }
        f.setLayoutParams(lp(dp(sizeDp), dp(sizeDp)));
        return f;
    }

    /** One asset as a full-width tappable row (AssetRow on the web). */
    View assetRow(JSONObject a, Images images, View.OnClickListener l) {
        LinearLayout row = hbox();
        row.setMinimumHeight(dp(72));
        row.setPadding(dp(16), dp(12), dp(16), dp(12));
        row.addView(thumb(a.optString("image", null), 48, images));
        LinearLayout mid = vbox();
        mid.setPadding(dp(12), 0, dp(12), 0);
        mid.addView(oneLine(bold(a.optString("title"), 15, ZINC_900)));
        String code = a.isNull("rnp_code") ? a.optString("code") : a.optString("rnp_code");
        mid.addView(oneLine(mono(code, 12, ZINC_500)));
        String holder = a.isNull("holder") ? "" : "👤 " + a.optString("holder");
        String loc = a.isNull("loc") ? "" : "📍 " + a.optString("loc");
        String who = (holder + (holder.isEmpty() || loc.isEmpty() ? "" : "  ") + loc).trim();
        if (!who.isEmpty()) mid.addView(oneLine(text(who, 12, ZINC_500)));
        row.addView(mid, weight(1));
        LinearLayout right = vbox();
        right.setGravity(Gravity.END);
        right.addView(badge(a.optString("status"), a.optString("status_label")));
        TextView chev = text("›", 20, ZINC_300);
        right.addView(chev, new LinearLayout.LayoutParams(WRAP, WRAP) {{ gravity = Gravity.END; }});
        row.addView(right);
        tap(row, l);
        return row;
    }

    /** One booking as a full-width tappable row (BookingRow on the web). */
    View bookingRow(JSONObject b, View.OnClickListener l) {
        LinearLayout row = vbox();
        row.setMinimumHeight(dp(72));
        row.setPadding(dp(16), dp(12), dp(16), dp(12));
        LinearLayout top = hbox();
        top.setGravity(Gravity.TOP);
        top.addView(bold(b.optString("name"), 15, ZINC_900), weight(1));
        TextView badge = badge(b.optString("status"), b.optString("status_label"));
        LinearLayout.LayoutParams bp = lp(WRAP, WRAP);
        bp.leftMargin = dp(12);
        top.addView(badge, bp);
        row.addView(top);
        String who = b.isNull("custodian") ? "-" : b.optString("custodian");
        TextView l1 = text("👤 " + who + " · " + I18n.t("{n} รายการ").replace("{n}", String.valueOf(b.optInt("n"))), 12, ZINC_500);
        l1.setPadding(0, dp(4), 0, 0);
        row.addView(l1);
        row.addView(text("🕒 " + b.optString("start") + " → " + b.optString("end"), 12, ZINC_500));
        tap(row, l);
        return row;
    }
}
