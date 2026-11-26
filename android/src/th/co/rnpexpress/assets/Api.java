package th.co.rnpexpress.assets;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;

import javax.net.ssl.HostnameVerifier;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSession;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;

/**
 * JSON client for the RNP Assets server's app API (/api/app/*). Call it off the main thread.
 *
 * The server uses the company's self-signed certificate. The build bundles that certificate
 * (res/raw/server.crt), and the app trusts exactly it, besides the usual public CAs.
 * After pairing, every call carries "Authorization: Bearer <app token>" and the chosen language.
 */
final class Api {
    static final class HttpError extends Exception {
        final int status; final String code;
        HttpError(int status, String msg, String code) { super(msg); this.status = status; this.code = code; }
        boolean signedOut() { return status == 401 || "auth".equals(code); }
    }

    private final SharedPreferences prefs;
    private final String base;
    private SSLSocketFactory sslFactory;
    private HostnameVerifier hostVerifier;

    Api(Context ctx, SharedPreferences prefs) {
        this.prefs = prefs;
        String b = ctx.getString(R.string.base_url).trim();
        while (b.endsWith("/")) b = b.substring(0, b.length() - 1);
        base = b;
        try {
            InputStream in = ctx.getResources().openRawResource(R.raw.server);
            final X509Certificate pinned = (X509Certificate) CertificateFactory.getInstance("X.509").generateCertificate(in);
            in.close();
            final byte[] pinnedDer = pinned.getEncoded();
            TrustManagerFactory tmf = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            tmf.init((KeyStore) null);
            X509TrustManager sys = null;
            for (TrustManager m : tmf.getTrustManagers()) if (m instanceof X509TrustManager) sys = (X509TrustManager) m;
            final X509TrustManager def = sys;
            X509TrustManager tm = new X509TrustManager() {
                @Override public void checkClientTrusted(X509Certificate[] chain, String type) throws CertificateException {
                    if (def != null) def.checkClientTrusted(chain, type);
                }
                @Override public void checkServerTrusted(X509Certificate[] chain, String type) throws CertificateException {
                    if (chain != null && chain.length > 0 && MessageDigest.isEqual(chain[0].getEncoded(), pinnedDer)) return;
                    if (def == null) throw new CertificateException("untrusted");
                    def.checkServerTrusted(chain, type);
                }
                @Override public X509Certificate[] getAcceptedIssuers() {
                    return def != null ? def.getAcceptedIssuers() : new X509Certificate[0];
                }
            };
            SSLContext ssl = SSLContext.getInstance("TLS");
            ssl.init(null, new TrustManager[]{tm}, null);
            sslFactory = ssl.getSocketFactory();
            hostVerifier = new HostnameVerifier() {
                @Override public boolean verify(String host, SSLSession s) {
                    if (HttpsURLConnection.getDefaultHostnameVerifier().verify(host, s)) return true;
                    try { return MessageDigest.isEqual(s.getPeerCertificates()[0].getEncoded(), pinnedDer); } catch (Exception e) { return false; }
                }
            };
        } catch (Exception e) {
            sslFactory = null; // no bundled certificate: public CAs only
        }
    }

    String base() { return base; }

    boolean paired() { return !prefs.getString("token", "").isEmpty(); }

    static String enc(String s) {
        try { return URLEncoder.encode(s == null ? "" : s, "UTF-8"); } catch (Exception e) { return ""; }
    }

    JSONObject get(String path) throws Exception { return json(request("GET", path, null, true)); }

    JSONObject post(String path, JSONObject body) throws Exception { return json(request("POST", path, body, true)); }

    /** Pairing: an old token must not be sent. */
    JSONObject postNoAuth(String path, JSONObject body) throws Exception { return json(request("POST", path, body, false)); }

    byte[] bytes(String path) throws Exception { return request("GET", path, null, true); }

    private JSONObject json(byte[] raw) throws Exception { return new JSONObject(new String(raw, "UTF-8")); }

    private byte[] request(String method, String path, JSONObject body, boolean withToken) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(base + path).openConnection();
        if (c instanceof HttpsURLConnection && sslFactory != null) {
            ((HttpsURLConnection) c).setSSLSocketFactory(sslFactory);
            ((HttpsURLConnection) c).setHostnameVerifier(hostVerifier);
        }
        c.setConnectTimeout(8000);
        c.setReadTimeout(20000);
        c.setInstanceFollowRedirects(false);
        c.setUseCaches(false);
        c.setRequestMethod(method);
        c.setRequestProperty("Accept", "application/json");
        c.setRequestProperty("User-Agent", "RNPAssets-Android/" + BuildInfo.VERSION);
        c.setRequestProperty("X-Lang", I18n.lang());
        String token = prefs.getString("token", "");
        if (withToken && !token.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + token);
        if (body != null) {
            byte[] b = body.toString().getBytes("UTF-8");
            c.setDoOutput(true);
            c.setFixedLengthStreamingMode(b.length);
            c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            OutputStream os = c.getOutputStream();
            os.write(b);
            os.close();
        }
        int status = c.getResponseCode();
        byte[] raw = read(status >= 400 ? c.getErrorStream() : c.getInputStream());
        c.disconnect();
        if (status >= 300 && status < 400) throw new HttpError(401, I18n.t("กรุณาเชื่อมต่อแอปใหม่"), "auth");
        if (status >= 400) {
            String msg = "", code = "";
            try {
                JSONObject j = new JSONObject(new String(raw, "UTF-8"));
                msg = j.optString("error", ""); code = j.optString("code", "");
            } catch (Exception ignored) {}
            if (msg.isEmpty()) {
                msg = status == 404 ? I18n.t("เซิร์ฟเวอร์ยังไม่รองรับแอปนี้ (ต้องอัปเดตเว็บเป็นเวอร์ชันล่าสุด)")
                        : I18n.t("เซิร์ฟเวอร์ผิดพลาด") + " (" + status + ")";
            }
            throw new HttpError(status, msg, code);
        }
        return raw;
    }

    private static byte[] read(InputStream in) throws Exception {
        if (in == null) return new byte[0];
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        in.close();
        return out.toByteArray();
    }
}
