package th.co.rnpexpress.assets;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Handler;
import android.os.Looper;
import android.util.LruCache;
import android.widget.ImageView;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Loads asset photos through the app API (they need the app token), with a small memory cache. */
final class Images {
    private final Api api;
    private final ExecutorService pool = Executors.newFixedThreadPool(3);
    private final Handler main = new Handler(Looper.getMainLooper());
    private final LruCache<String, Bitmap> cache = new LruCache<String, Bitmap>(16 * 1024 * 1024) {
        @Override protected int sizeOf(String k, Bitmap b) { return b.getByteCount(); }
    };

    Images(Api api) { this.api = api; }

    void load(final String name, final ImageView into) {
        into.setTag(name);
        Bitmap hit = cache.get(name);
        if (hit != null) { into.setImageBitmap(hit); return; }
        pool.execute(new Runnable() {
            @Override public void run() {
                Bitmap bmp = null;
                try {
                    byte[] raw = api.bytes("/api/app/image/" + Api.enc(name));
                    BitmapFactory.Options o = new BitmapFactory.Options();
                    o.inJustDecodeBounds = true;
                    BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
                    int sample = 1;
                    while (Math.max(o.outWidth, o.outHeight) / sample > 1280) sample *= 2;
                    o = new BitmapFactory.Options();
                    o.inSampleSize = sample;
                    bmp = BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
                } catch (Exception ignored) {}
                final Bitmap b = bmp;
                if (b == null) return;
                cache.put(name, b);
                main.post(new Runnable() {
                    @Override public void run() { if (name.equals(into.getTag())) into.setImageBitmap(b); }
                });
            }
        });
    }
}
