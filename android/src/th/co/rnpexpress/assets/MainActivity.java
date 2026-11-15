package th.co.rnpexpress.assets;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.net.http.SslCertificate;
import android.net.http.SslError;
import android.os.Bundle;
import android.util.Base64;
import android.view.KeyEvent;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.InputStream;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.Arrays;

/**
 * Shows the RNP Assets web app full screen.
 *
 * The server uses the company's self-signed certificate, which Android does not trust for apps,
 * so the WebView accepts exactly that certificate (bundled in res/raw/server.crt) and nothing else.
 * Google does not allow sign-in inside a WebView, so sign-in runs in the phone's browser and comes
 * back through rnpassets://auth with a one-time token that only this install can redeem.
 *
 * The app opens the phone pages (/mobile by default, set by START_PATH in deploy/build-apk.sh)
 * and stays in portrait.
 */
public class MainActivity extends Activity {
    private static final int REQ_CAMERA = 1;
    private static final int REQ_FILE = 2;

    private WebView web;
    private Uri base;
    private String startPath;
    private byte[] pinnedSha256;
    private PermissionRequest pendingPermission;
    private ValueCallback<Uri[]> pendingFiles;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        base = Uri.parse(getString(R.string.base_url));
        startPath = getString(R.string.start_path);
        pinnedSha256 = sha256(readPinnedCert());

        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUserAgentString(s.getUserAgentString() + " RNPAssetsApp/" + BuildInfo.VERSION);
        CookieManager.getInstance().setAcceptCookie(true);
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String ua, String disposition, String mime, long length) {
                Toast.makeText(MainActivity.this, R.string.download_unsupported, Toast.LENGTH_LONG).show();
            }
        });

        if (state != null) web.restoreState(state);
        if (!handle(getIntent()) && state == null) web.loadUrl(base.toString() + startPath);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handle(intent);
    }

    /** Finishes a browser sign-in; returns false when the intent is a plain launch. */
    private boolean handle(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data == null || !"rnpassets".equals(data.getScheme())) return false;
        String token = data.getQueryParameter("t");
        String verifier = prefs().getString("verifier", null);
        String next = prefs().getString("next", startPath);
        prefs().edit().remove("verifier").remove("next").apply();
        if (token == null || verifier == null) {
            web.loadUrl(base.buildUpon().path("/login").appendQueryParameter("next", startPath).build().toString());
            return true;
        }
        web.loadUrl(base.buildUpon().path("/api/auth/app")
                .appendQueryParameter("t", token)
                .appendQueryParameter("v", verifier)
                .appendQueryParameter("next", next).build().toString());
        return true;
    }

    /** Opens Google sign-in in the browser with a fresh verifier kept on this phone. */
    private void startBrowserLogin(Uri loginUrl) {
        byte[] raw = new byte[32];
        new SecureRandom().nextBytes(raw);
        String verifier = b64url(raw);
        // After sign-in, go back to the page that asked for it, or to the app's start page.
        String next = loginUrl.getQueryParameter("next");
        if (next == null || !next.startsWith("/") || next.startsWith("//") || "/".equals(next)) next = startPath;
        prefs().edit().putString("verifier", verifier).putString("next", next).apply();
        String challenge = b64url(sha256(verifier.getBytes()));
        Uri.Builder b = base.buildUpon().path("/api/auth/google").appendQueryParameter("app", challenge)
                .appendQueryParameter("next", next);
        openExternal(b.build());
    }

    private void openExternal(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, R.string.no_browser, Toast.LENGTH_LONG).show();
        }
    }

    private boolean isOurs(Uri uri) {
        return uri.getHost() != null && uri.getHost().equalsIgnoreCase(base.getHost());
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            Uri uri = Uri.parse(url);
            if (isOurs(uri)) {
                if ("/api/auth/google".equals(uri.getPath())) {
                    startBrowserLogin(uri);
                    return true;
                }
                return false;
            }
            openExternal(uri);
            return true;
        }

        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
            if (isOurs(Uri.parse(error.getUrl())) && matchesPinned(error.getCertificate())) {
                handler.proceed();
            } else {
                handler.cancel();
                Toast.makeText(MainActivity.this, R.string.cert_mismatch, Toast.LENGTH_LONG).show();
            }
        }

        @Override
        public void onReceivedError(WebView view, int code, String description, String failingUrl) {
            String html = "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
                    + "<body style='font-family:sans-serif;text-align:center;padding:48px 24px;color:#3f3f46'>"
                    + "<p style='font-size:18px'>" + getString(R.string.offline_title) + "</p>"
                    + "<p style='font-size:14px'>" + getString(R.string.offline_body) + "</p>"
                    + "<a href='" + base + startPath + "' style='display:inline-block;margin-top:16px;padding:12px 24px;"
                    + "border-radius:8px;background:#ea580c;color:#fff;text-decoration:none'>"
                    + getString(R.string.retry) + "</a></body></html>";
            view.loadDataWithBaseURL(null, html, "text/html", "utf-8", failingUrl);
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            if (!Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)
                    || !isOurs(request.getOrigin())) {
                request.deny();
                return;
            }
            if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            } else {
                pendingPermission = request;
                requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
            }
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (pendingFiles != null) pendingFiles.onReceiveValue(null);
            pendingFiles = callback;
            try {
                startActivityForResult(params.createIntent(), REQ_FILE);
            } catch (ActivityNotFoundException e) {
                pendingFiles = null;
                return false;
            }
            return true;
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        if (code != REQ_CAMERA || pendingPermission == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            pendingPermission.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } else {
            pendingPermission.deny();
        }
        pendingPermission = null;
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == REQ_FILE && pendingFiles != null) {
            pendingFiles.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            pendingFiles = null;
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && web.canGoBack()) {
            web.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    private boolean matchesPinned(SslCertificate cert) {
        if (cert == null) return false;
        // SslCertificate.getX509Certificate() needs API 29; saveState exposes the same DER bytes on every version.
        byte[] der = SslCertificate.saveState(cert).getByteArray("x509-certificate");
        return der != null && MessageDigest.isEqual(sha256(der), pinnedSha256);
    }

    private byte[] readPinnedCert() {
        try (InputStream in = getResources().openRawResource(R.raw.server)) {
            X509Certificate c = (X509Certificate) CertificateFactory.getInstance("X.509").generateCertificate(in);
            return c.getEncoded();
        } catch (Exception e) {
            throw new IllegalStateException("bad bundled certificate", e);
        }
    }

    private SharedPreferences prefs() {
        return getSharedPreferences("auth", MODE_PRIVATE);
    }

    private static byte[] sha256(byte[] data) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(data);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static String b64url(byte[] data) {
        return Base64.encodeToString(data, Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP);
    }
}
