package io.github.hob32.weemovies;

import android.app.Activity;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.util.Collections;
import java.io.InputStream;
import java.io.ByteArrayInputStream;
import java.util.Scanner;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.view.*;
import android.webkit.*;
import android.widget.*;

public final class Main extends Activity {
    private static final String HOME = "https://hob32.github.io/MOV732/";
    private final java.util.Set<String> adHosts = new java.util.HashSet<>();

    private String asset(String file) throws java.io.IOException {
        try (InputStream in = getAssets().open(file);
             Scanner reader = new Scanner(in, "UTF-8").useDelimiter("\\A")) {
            return reader.next();
        }
    }
    private boolean blockedHost(String host) {
        while (!host.isEmpty()) {
            if (adHosts.contains(host)) return true;
            int dot = host.indexOf('.');
            if (dot < 0) break;
            host = host.substring(dot+1);
        }
        return false;
    }
    private static String clientStatus(boolean tv, boolean filtered) {
        // Only the WeeMovies top-level document receives app status.
        return "if (self === top && location.href.startsWith('" + HOME + "')) {"
            + "window.weeClient={platform:'" + (tv ? "tv" : "android") + "',filtered:" + filtered + "};"
            + "window.dispatchEvent(new Event('weeclient'));}";
    }
    private boolean outsidePlayerScript(WebResourceRequest request, String host) {
        String ref = request.getRequestHeaders().get("Referer");
        if (ref == null) return false;
        String source = Uri.parse(ref).getHost();
        if (!"vidzee.site".equals(source) && !"vidnest.pro".equals(source)) return false;
        String path = request.getUrl().getPath();
        if (!"script".equals(request.getRequestHeaders().get("Sec-Fetch-Dest")) &&
                (path == null || !(path.endsWith(".js") || path.endsWith(".mjs")))) return false;
        return !(host.equals("vidzee.site") || host.endsWith(".vidzee.site") ||
                host.equals("vidnest.pro") || host.endsWith(".vidnest.pro") ||
                host.equals("cdn.jsdelivr.net") || host.equals("cdnjs.cloudflare.com") || host.equals("unpkg.com"));
    }
    private boolean installShield(WebView view, boolean tv) {
        try {
            org.json.JSONArray rules = new org.json.JSONArray(asset("rules.json"));
            org.json.JSONArray hosts = rules.getJSONObject(0).getJSONObject("condition").getJSONArray("requestDomains");
            for (int i=0; i<hosts.length(); i++) adHosts.add(hosts.getString(i));
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return false;
            WebViewCompat.addDocumentStartJavaScript(view, asset("guard.js"), Collections.singleton("*"));
            WebViewCompat.addDocumentStartJavaScript(view, clientStatus(tv, true), Collections.singleton("https://hob32.github.io"));
            return true;
        } catch (Exception | LinkageError unavailable) {
            return false;
        }
    }
    private WebView web;
    private FrameLayout root;
    private View video;
    private WebChromeClient.CustomViewCallback callback;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        root.setBackgroundColor(0xff09090b);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(root);
        web = new WebView(this);
        web.setBackgroundColor(0xff09090b);
        root.addView(web, -1, -1);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        boolean tv = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_TYPE_MASK) == Configuration.UI_MODE_TYPE_TELEVISION;
        final boolean filtered = installShield(web, tv);
        web.setDownloadListener((url, agent, disposition, type, length) -> {});
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String url) {
                if (url.startsWith(HOME)) v.evaluateJavascript(clientStatus(tv, filtered), null);
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String host = r.getUrl().getHost();
                if (host != null) {
                    host = host.toLowerCase(java.util.Locale.ROOT);
                    if (outsidePlayerScript(r, host)) return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
                    if (blockedHost(host))
                            return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
                }
                return null;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri uri = r.getUrl();
                if (!"https".equals(uri.getScheme())) return true;
                if (!r.isForMainFrame()) return false;
                if (uri.toString().startsWith(HOME)) return false;
                if (r.hasGesture() && ("www.themoviedb.org".equals(uri.getHost()) || "www.youtube.com".equals(uri.getHost()))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (Exception ignored) {}
                }
                return true;
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (!r.isForMainFrame()) return;
                Button retry = new Button(Main.this);
                retry.setText("Connection lost. Retry WeeMovies");
                retry.setOnClickListener(btn -> { root.removeView(btn); web.loadUrl(HOME); });
                root.addView(retry, new FrameLayout.LayoutParams(-2,-2,Gravity.CENTER));
                retry.requestFocus();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onCreateWindow(WebView v, boolean dialog, boolean gesture, android.os.Message msg) { return false; }
            @Override public boolean onJsAlert(WebView v, String url, String text, JsResult result) { result.cancel(); return true; }
            @Override public boolean onJsConfirm(WebView v, String url, String text, JsResult result) { result.cancel(); return true; }
            @Override public boolean onJsPrompt(WebView v, String url, String text, String value, JsPromptResult result) { result.cancel(); return true; }
            @Override public void onShowCustomView(View view, CustomViewCallback cb) {
                if (video != null) { cb.onCustomViewHidden(); return; }
                callback = cb;
                video = view;
                web.setVisibility(View.INVISIBLE);
                root.addView(video, -1,-1);
                video.requestFocus();
                video.setSystemUiVisibility(5894);
            }
            @Override public void onHideCustomView() { exitVideo(); }
        });
        web.requestFocus();
        web.loadUrl(HOME);
    }
    private void exitVideo() {
        if (video == null) return;
        root.removeView(video);
        video = null;
        web.setVisibility(View.VISIBLE);
        web.requestFocus();
        callback.onCustomViewHidden();
    }
    @Override public void onBackPressed() {
        if (video != null) { exitVideo(); return; }
        web.evaluateJavascript("typeof weeBack==='function' && weeBack()", result -> {
            if (!"true".equals(result)) finish();
        });
    }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { root.removeView(web); web.destroy(); super.onDestroy(); }
}
