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
    private final java.util.Set<String> players = new java.util.HashSet<>();
    private final java.util.Set<String> allowedScripts = new java.util.HashSet<>();
    private final java.util.Set<String> allowedFrames = new java.util.HashSet<>();
    private String readyScript = "";

    private String asset(String file) throws java.io.IOException {
        try (InputStream in = getAssets().open(file);
             Scanner reader = new Scanner(in, "UTF-8").useDelimiter("\\A")) {
            return reader.next();
        }
    }
    private static boolean matches(java.util.Set<String> domains, String host) {
        if (host == null) return false;
        while (!host.isEmpty()) {
            if (domains.contains(host)) return true;
            int dot = host.indexOf('.');
            if (dot < 0) break;
            host = host.substring(dot+1);
        }
        return false;
    }
    private static String clientStatus(boolean tv, boolean filtered) {
        // Only the WeeMovies top-level document receives app status.
        return "if (self === top && location.href.startsWith('" + HOME + "')) {"
            + "window.weeClient={platform:'" + (tv ? "tv" : "android") + "',filtered:" + filtered + ",framePolicy:2,playApi:true,backupPlayers:true,sportPlayer:true,sportsChannels:true,castSettings:true};"
            + "window.dispatchEvent(new Event('weeclient'));}";
    }
    private boolean outsidePlayerScript(WebResourceRequest request, String host) {
        String ref = request.getRequestHeaders().get("Referer");
        String source = ref == null ? null : Uri.parse(ref).getHost();
        if (source != null && !matches(players, source)) return false;
        String path = request.getUrl().getPath();
        String dest = request.getRequestHeaders().get("Sec-Fetch-Dest");
        if (!"script".equals(dest) && !"worker".equals(dest) && !"sharedworker".equals(dest) &&
                (path == null || !(path.endsWith(".js") || path.endsWith(".mjs")))) return false;
        if (source == null && (request.getUrl().toString().startsWith(HOME)
                || "www.youtube-nocookie.com".equals(host) || "www.youtube.com".equals(host)
                || "s.ytimg.com".equals(host))) return false;
        return !matches(allowedScripts, host);
    }
    private static void addDomains(java.util.Set<String> target, org.json.JSONArray domains)
            throws org.json.JSONException {
        for (int i=0; i<domains.length(); i++) target.add(domains.getString(i));
    }
    // WebView has no Chrome extension manager. Register the bundled Shield
    // scripts and map its network rules onto WebView's native callbacks.
    private boolean installShield(WebView view, boolean tv) {
        try {
            org.json.JSONObject manifest = new org.json.JSONObject(asset("manifest.json"));
            String path = manifest.getJSONObject("declarative_net_request")
                    .getJSONArray("rule_resources").getJSONObject(0).getString("path");
            org.json.JSONArray rules = new org.json.JSONArray(asset(path));
            for (int i=0; i<rules.length(); i++) {
                org.json.JSONObject rule = rules.getJSONObject(i);
                org.json.JSONObject condition = rule.getJSONObject("condition");
                if (rule.getInt("id") == 3) {
                    addDomains(allowedFrames, condition.getJSONArray("excludedRequestDomains"));
                    continue;
                }
                if (condition.has("requestDomains")) addDomains(adHosts, condition.getJSONArray("requestDomains"));
                if (condition.has("excludedRequestDomains")) {
                    addDomains(players, condition.getJSONArray("initiatorDomains"));
                    addDomains(allowedScripts, condition.getJSONArray("excludedRequestDomains"));
                }
            }
            if (allowedFrames.isEmpty() || players.isEmpty() || adHosts.isEmpty()) return false;
            allowedFrames.add("www.youtube-nocookie.com");
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return false;
            org.json.JSONArray scripts = manifest.getJSONArray("content_scripts");
            boolean registered = false;
            for (int i=0; i<scripts.length(); i++) {
                org.json.JSONObject script = scripts.getJSONObject(i);
                String file = script.getJSONArray("js").getString(0);
                if ("guard.js".equals(file) && "document_start".equals(script.getString("run_at"))) {
                    WebViewCompat.addDocumentStartJavaScript(view, asset(file), Collections.singleton("*"));
                    registered = true;
                } else if ("status.js".equals(file)) readyScript = asset(file);
            }
            if (!registered) return false;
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
        s.setGeolocationEnabled(false);
        s.setSupportMultipleWindows(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        boolean tv = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_TYPE_MASK) == Configuration.UI_MODE_TYPE_TELEVISION;
        final boolean filtered = installShield(web, tv);
        web.setDownloadListener((url, agent, disposition, type, length) -> {});
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String url) {
                if (url.startsWith(HOME)) {
                    String notify = filtered ? "if (self === top && location.href.startsWith('" + HOME + "')) {" + readyScript + "}" : "";
                    v.evaluateJavascript(clientStatus(tv, filtered) + notify, null);
                }
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String dest = r.getRequestHeaders().get("Sec-Fetch-Dest");
                if ((r.isForMainFrame() && !r.getUrl().toString().startsWith(HOME))
                    || (("iframe".equals(dest) || "frame".equals(dest)) &&
                        !matches(allowedFrames, r.getUrl().getHost())))
                    return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
                String host = r.getUrl().getHost();
                if (host != null) {
                    host = host.toLowerCase(java.util.Locale.ROOT);
                    if (outsidePlayerScript(r, host)) return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
                    if (matches(adHosts,host))
                            return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
                }
                return null;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri uri = r.getUrl();
                if ("weemovies://cast".equals(uri.toString()) && r.isForMainFrame()
                        && r.hasGesture() && v.getUrl() != null && v.getUrl().startsWith(HOME)) {
                    try { startActivity(new Intent(android.provider.Settings.ACTION_CAST_SETTINGS)); }
                    catch (android.content.ActivityNotFoundException | SecurityException unavailable) {
                        Toast.makeText(Main.this, "Use Cast or Smart View in Quick Settings", Toast.LENGTH_LONG).show();
                    }
                    return true;
                }
                if (!"https".equals(uri.getScheme())) return true;
                if (!r.isForMainFrame()) return !matches(allowedFrames, uri.getHost());
                if (uri.toString().startsWith(HOME)) return false;
                if (r.hasGesture() && v.getUrl() != null && v.getUrl().startsWith(HOME) &&
                    uri.toString().matches("https://(matchora[.](pro|st|cyou)/embed/(match|channel)/[1-9][0-9]{0,12}|streams[.]esportex[.]site/playn#[a-zA-Z0-9_+=/-]+|www[.]dazn[.]com/en-US/sport/Sport:2x2oqzx60orpoeugkd754ga17|www[.]nfl[.]com/ways-to-watch/|www[.]fifa[.]com/en/dazn|f1tv[.]formula1[.]com/)")) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (Exception ignored) { Toast.makeText(Main.this, "No browser available", Toast.LENGTH_LONG).show(); }
                    return true;
                }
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
            @Override public void onPermissionRequest(PermissionRequest request) { request.deny(); }
            @Override public boolean onJsBeforeUnload(WebView v, String url, String msg, JsResult result) { result.confirm(); return true; }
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
