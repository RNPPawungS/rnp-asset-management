package th.co.rnpexpress.assets;

import android.app.Activity;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.SurfaceTexture;
import android.hardware.Camera;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.view.Surface;
import android.view.TextureView;
import android.view.View;
import android.widget.FrameLayout;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.HybridBinarizer;

import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/**
 * Live camera preview that reads QR codes (asset labels and the web's pairing QR), using the
 * framework camera API and ZXing. Call start() once the camera permission is granted and stop()
 * when leaving; the listener gets one result on the main thread, then scanning pauses.
 */
@SuppressWarnings("deprecation")
final class QrScanView extends FrameLayout implements TextureView.SurfaceTextureListener, Camera.PreviewCallback {
    interface Listener { void onQr(String text); void onCameraError(); }

    private final TextureView surface; // a TextureView, so the cropped preview is clipped to the box
    private final Handler main = new Handler(Looper.getMainLooper());
    private final MultiFormatReader reader = new MultiFormatReader();
    private Listener listener;
    private Camera camera;
    private HandlerThread thread;
    private Handler worker;
    private boolean hasSurface, wanted, done;
    private int previewW, previewH, rotation;

    QrScanView(Context ctx) {
        super(ctx);
        setBackgroundColor(Color.rgb(24, 24, 27));
        surface = new TextureView(ctx);
        surface.setSurfaceTextureListener(this);
        addView(surface);
        addView(new Finder(ctx), new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        Map<DecodeHintType, Object> hints = new EnumMap<DecodeHintType, Object>(DecodeHintType.class);
        hints.put(DecodeHintType.POSSIBLE_FORMATS, Collections.singletonList(BarcodeFormat.QR_CODE));
        hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        reader.setHints(hints);
    }

    void setListener(Listener l) { listener = l; }

    void start() {
        wanted = true;
        done = false;
        if (hasSurface) open();
    }

    void stop() {
        wanted = false;
        close();
    }

    /** Scan again after a result (e.g. the code was not found). */
    void resume() {
        done = false;
        if (camera != null) camera.setOneShotPreviewCallback(this);
    }

    private void open() {
        if (camera != null) return;
        try {
            int id = 0;
            Camera.CameraInfo info = new Camera.CameraInfo();
            for (int i = 0; i < Camera.getNumberOfCameras(); i++) {
                Camera.getCameraInfo(i, info);
                if (info.facing == Camera.CameraInfo.CAMERA_FACING_BACK) { id = i; break; }
            }
            Camera.getCameraInfo(id, info);
            camera = Camera.open(id);
            int deg = 0;
            if (getContext() instanceof Activity) {
                switch (((Activity) getContext()).getWindowManager().getDefaultDisplay().getRotation()) {
                    case Surface.ROTATION_90: deg = 90; break;
                    case Surface.ROTATION_180: deg = 180; break;
                    case Surface.ROTATION_270: deg = 270; break;
                }
            }
            rotation = info.facing == Camera.CameraInfo.CAMERA_FACING_FRONT ? (360 - (info.orientation + deg) % 360) % 360 : (info.orientation - deg + 360) % 360;
            camera.setDisplayOrientation(rotation);
            Camera.Parameters p = camera.getParameters();
            Camera.Size best = null;
            for (Camera.Size s : p.getSupportedPreviewSizes()) {
                if (s.width * s.height > 1920 * 1080) continue;
                if (best == null || s.width * s.height > best.width * best.height) best = s;
            }
            if (best != null) p.setPreviewSize(best.width, best.height);
            List<String> focus = p.getSupportedFocusModes();
            if (focus.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE)) p.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
            else if (focus.contains(Camera.Parameters.FOCUS_MODE_AUTO)) p.setFocusMode(Camera.Parameters.FOCUS_MODE_AUTO);
            camera.setParameters(p);
            Camera.Size s = camera.getParameters().getPreviewSize();
            previewW = s.width; previewH = s.height;
            requestLayout();
            camera.setPreviewTexture(surface.getSurfaceTexture());
            thread = new HandlerThread("qr");
            thread.start();
            worker = new Handler(thread.getLooper());
            camera.startPreview();
            camera.setOneShotPreviewCallback(this);
        } catch (Exception e) {
            close();
            if (listener != null) listener.onCameraError();
        }
    }

    private void close() {
        if (camera != null) {
            try { camera.setPreviewCallback(null); camera.stopPreview(); } catch (Exception ignored) {}
            camera.release();
            camera = null;
        }
        if (thread != null) { thread.quit(); thread = null; worker = null; }
    }

    @Override public void onPreviewFrame(final byte[] data, Camera cam) {
        final Handler w = worker;
        if (w == null || done) return;
        final int width = previewW, height = previewH;
        w.post(new Runnable() {
            @Override public void run() {
                String text = null;
                try {
                    PlanarYUVLuminanceSource src = new PlanarYUVLuminanceSource(data, width, height, 0, 0, width, height, false);
                    Result r = reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(src)));
                    text = r.getText();
                } catch (Exception ignored) {
                } finally {
                    reader.reset();
                }
                final String found = text;
                main.post(new Runnable() {
                    @Override public void run() {
                        if (camera == null || done) return;
                        if (found != null && !found.isEmpty()) {
                            done = true;
                            if (listener != null) listener.onQr(found);
                        } else {
                            camera.setOneShotPreviewCallback(QrScanView.this);
                        }
                    }
                });
            }
        });
    }

    @Override public void onSurfaceTextureAvailable(SurfaceTexture t, int w, int h) { hasSurface = true; if (wanted) open(); }
    @Override public void onSurfaceTextureSizeChanged(SurfaceTexture t, int w, int h) {}
    @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture t) { hasSurface = false; close(); return true; }
    @Override public void onSurfaceTextureUpdated(SurfaceTexture t) {}

    @Override protected void onLayout(boolean changed, int l, int t, int r, int b) {
        int w = r - l, h = b - t;
        // Fill the box keeping the camera's aspect ratio (centre crop).
        int pw = previewW, ph = previewH;
        if (rotation == 90 || rotation == 270) { int x = pw; pw = ph; ph = x; }
        int sw = w, sh = h;
        if (pw > 0 && ph > 0) {
            if (w * ph > h * pw) { sw = w; sh = w * ph / pw; } else { sh = h; sw = h * pw / ph; }
        }
        surface.layout((w - sw) / 2, (h - sh) / 2, (w + sw) / 2, (h + sh) / 2);
        for (int i = 1; i < getChildCount(); i++) getChildAt(i).layout(0, 0, w, h);
    }

    /** Orange corner marks around the area to aim at. */
    private static final class Finder extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        Finder(Context c) {
            super(c);
            p.setColor(Color.rgb(234, 88, 12));
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeWidth(4 * c.getResources().getDisplayMetrics().density);
        }
        @Override protected void onDraw(Canvas c) {
            float w = getWidth(), h = getHeight(), s = Math.min(w, h) * 0.62f, k = s * 0.18f;
            float x0 = (w - s) / 2, y0 = (h - s) / 2, x1 = x0 + s, y1 = y0 + s;
            Path path = new Path();
            path.moveTo(x0, y0 + k); path.lineTo(x0, y0); path.lineTo(x0 + k, y0);
            path.moveTo(x1 - k, y0); path.lineTo(x1, y0); path.lineTo(x1, y0 + k);
            path.moveTo(x1, y1 - k); path.lineTo(x1, y1); path.lineTo(x1 - k, y1);
            path.moveTo(x0 + k, y1); path.lineTo(x0, y1); path.lineTo(x0, y1 - k);
            c.drawPath(path, p);
        }
    }
}
