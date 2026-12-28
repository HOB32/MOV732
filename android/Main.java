package io.github.hob32.weemovies;

import android.app.Activity;
import android.app.AppOpsManager;
import android.app.PictureInPictureParams;
import android.content.pm.PackageManager;
import android.graphics.Rect;
import android.os.Build;
import android.util.Rational;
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
    private static boolean shieldFrame(Uri uri) {
        return (HOME + "assets/tv-player.html").equals(
                uri.buildUpon().clearQuery().fragment(null).build().toString());
    }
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
            + "window.weeClient={platform:'" + (tv ? "tv" : "android") + "',filtered:" + filtered + ",frameCheck:" + filtered + ",framePolicy:2,videoShield:true,playApi:true,backupPlayers:true,sportPlayer:true,sportsChannels:true,castSettings:true};"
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
                    // Android's built-in error document can still fire iframe
                    // load. A live HTTPS player can answer this probe.
                    String probe = "if (self !== top && parent === top && location.protocol === 'https:') " +
                        "addEventListener('message',e=>{if(e.source===top && e.origin==='https://hob32.github.io' " +
                        "&& e.data==='wee:frame-check') top.postMessage('wee:frame-ready',e.origin);});\n";
                    WebViewCompat.addDocumentStartJavaScript(view, probe + asset(file), Collections.singleton("*"));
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
    private boolean miniSupported, miniActive, autoMini, stopped, enteringMini, explainedBlock;
    private String playerScript;
    private Rect playerBounds;

    private boolean resumed, inlinePlaying;
    private void updateDisplay() {
        // Keep the visible root awake across fullscreen transitions, never in PiP.
        root.setKeepScreenOn(resumed && !miniActive && (video != null || inlinePlaying));
    }
    private boolean installPlayerBridge(boolean tv) {
        boolean mini = !tv && Build.VERSION.SDK_INT >= 26 &&
                getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
        try {
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return false;
            java.util.Set<String> origin = Collections.singleton("https://hob32.github.io");
            String script = "(" + asset("pip.js") + ")(" + new org.json.JSONArray(players) + "," + mini + ");";
            WebViewCompat.addWebMessageListener(web, "WeeMini", origin, (view, message, source, main, reply) -> {
                if (!main || isFinishing() || isDestroyed() ||
                        view.getUrl() == null || !view.getUrl().startsWith(HOME) ||
                        message.getType() != androidx.webkit.WebMessageCompat.TYPE_STRING) return;
                String command = message.getData();
                if (stopped || command == null || command.length() > 100) return;
                if ("screen:on".equals(command) || "screen:off".equals(command)) {
                    inlinePlaying = "screen:on".equals(command);
                    updateDisplay();
                    return;
                }
                if (!miniSupported) return;
                if ("open".equals(command)) {
                    if (hasWindowFocus()) enterMini(true);
                } else if ("off".equals(command)) {
                    armMini(false, null);
                } else if (command.startsWith("on:")) {
                    armMini(true, playerRect(command.substring(3)));
                }
            });
            // Also retry after load if the message object wasn't ready at
            // document start, or the WebView only supports the scoped listener.
            playerScript = script;
            if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT))
                WebViewCompat.addDocumentStartJavaScript(web, script, origin);
            return mini;
        } catch (Exception | LinkageError unsupported) {
            return mini && playerScript != null;
        }
    }
    // Bounds are fractions of the WebView viewport in ten-thousandths.
    private Rect playerRect(String data) {
        String[] values = data.split(",");
        if (values.length != 4) return null;
        int[] xy = new int[2];
        web.getLocationInWindow(xy);
        int[] sides = new int[4];
        for (int i = 0; i < 4; i++) {
            int n;
            try { n = Integer.parseInt(values[i]); } catch (NumberFormatException ex) { return null; }
            if (n < 0 || n > 10000) return null;
            sides[i] = xy[i % 2] + Math.round(n * (i % 2 == 0 ? web.getWidth() : web.getHeight()) / 10000f);
        }
        Rect rect = new Rect(sides[0], sides[1], sides[2], sides[3]);
        return rect.isEmpty() ? null : rect;
    }
    private PictureInPictureParams miniParams() {
        PictureInPictureParams.Builder params = new PictureInPictureParams.Builder()
                .setAspectRatio(new Rational(16, 9));
        if (Build.VERSION.SDK_INT >= 31) params.setAutoEnterEnabled(autoMini);
        Rect bounds = new Rect();
        if (video != null && video.getGlobalVisibleRect(bounds)) params.setSourceRectHint(bounds);
        else if (playerBounds != null) params.setSourceRectHint(playerBounds);
        return params.build();
    }
    private void armMini(boolean enabled, Rect bounds) {
        if (!miniSupported) return;
        if (enabled && !autoMini && !miniActive && miniBlocked()) {
            if (!explainedBlock && resumed) {
                explainedBlock = true;
                Toast.makeText(this, "Picture-in-picture is off. Tap Mini player in player settings to allow it.",
                        Toast.LENGTH_LONG).show();
            }
            enabled = false;
        }
        autoMini = enabled;
        if (!miniActive) playerBounds = bounds;
        updateMini();
    }
    private void updateMini() {
        if (!miniSupported || miniActive || isFinishing() || isDestroyed()) return;
        try { setPictureInPictureParams(miniParams()); }
        catch (IllegalStateException | IllegalArgumentException | SecurityException ignored) {}
    }
    private boolean miniBlocked() {
        AppOpsManager ops = getSystemService(AppOpsManager.class);
        if (ops == null) return false;
        try {
            int mode = ops.checkOpNoThrow(AppOpsManager.OPSTR_PICTURE_IN_PICTURE,
                    android.os.Process.myUid(), getPackageName());
            return mode == AppOpsManager.MODE_IGNORED || mode == AppOpsManager.MODE_ERRORED;
        } catch (SecurityException unavailable) { return false; }
    }
    private void openMiniSettings() {
        Uri app = Uri.parse("package:" + getPackageName());
        for (String action : new String[]{"android.settings.PICTURE_IN_PICTURE_SETTINGS",
                android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS}) {
            try {
                startActivity(new Intent(action, app));
                return;
            } catch (android.content.ActivityNotFoundException | SecurityException unavailable) {}
        }
        Toast.makeText(this, "Allow picture-in-picture for WeeMovies in Android settings.",
                Toast.LENGTH_LONG).show();
    }
    private void enterMini(boolean manual) {
        if (!miniSupported || stopped || enteringMini || miniActive || isFinishing() ||
                isDestroyed() || isInPictureInPictureMode()) return;
        if (miniBlocked()) {
            if (manual) openMiniSettings();
            return;
        }
        try {
            enteringMini = true;
            if (enterPictureInPictureMode(miniParams())) return;
        } catch (IllegalStateException | IllegalArgumentException | SecurityException ignored) {}
        enteringMini = false;
        if (manual) Toast.makeText(this,
                "Couldn't open the mini player. Check picture-in-picture in Android settings.",
                Toast.LENGTH_LONG).show();
    }
    // Gesture navigation can use auto-enter. Other launchers explicitly ask
    // the activity to enter PiP, including on Android 12 and newer.
    @Override public boolean onPictureInPictureRequested() {
        if (autoMini) enterMini(false);
        return true;
    }
    @Override protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (autoMini) enterMini(false);
    }
    private void miniEvent(String name) {
        if (miniSupported && !isDestroyed())
            web.evaluateJavascript("window.dispatchEvent(new Event('wee:mini-" + name + "'))", null);
    }
    @Override public void onPictureInPictureModeChanged(boolean active, Configuration config) {
        super.onPictureInPictureModeChanged(active, config);
        if (!miniSupported) return;
        enteringMini = false;
        miniActive = active;
        updateDisplay();
        root.requestApplyInsets();
        // Dismissing PiP may report the mode change after onStop. Only a
        // visible activity may allow a late stream to start playing again.
        if (!stopped) miniEvent(active ? "enter" : "exit");
        if (!active) updateMini();
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        root.setBackgroundColor(0xff09090b);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (miniActive) {
                v.setPadding(0, 0, 0, 0);
                return insets;
            }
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
        miniSupported = installPlayerBridge(tv);
        web.setDownloadListener((url, agent, disposition, type, length) -> {});
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                inlinePlaying = false;
                updateDisplay();
                armMini(false, null);
            }
            @Override public void onPageFinished(WebView v, String url) {
                if (url.startsWith(HOME)) {
                    if (playerScript != null)
                        v.evaluateJavascript("if (!window.weeMiniInstalled) " + playerScript, null);
                    String notify = filtered ? "if (self === top && location.href.startsWith('" + HOME + "')) {" + readyScript + "}" : "";
                    v.evaluateJavascript(clientStatus(tv, filtered) + notify, null);
                }
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String dest = r.getRequestHeaders().get("Sec-Fetch-Dest");
                if ((r.isForMainFrame() && !r.getUrl().toString().startsWith(HOME))
                    || (("iframe".equals(dest) || "frame".equals(dest)) &&
                        !shieldFrame(r.getUrl()) && !matches(allowedFrames, r.getUrl().getHost())))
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
                if (!r.isForMainFrame()) return !shieldFrame(uri) && !matches(allowedFrames, uri.getHost());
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
            private void frameFailure(WebView v, WebResourceRequest r) {
                Uri uri = r.getUrl();
                if (r.isForMainFrame() || !"https".equals(uri.getScheme()) ||
                        (!shieldFrame(uri) && !matches(allowedFrames, uri.getHost())) || v.getUrl() == null ||
                        !v.getUrl().startsWith(HOME) || isFinishing() || isDestroyed()) return;
                // Some WebViews omit Sec-Fetch-Dest. Only an exact match to
                // the mounted URL is accepted in that case.
                String dest = r.getRequestHeaders().get("Sec-Fetch-Dest");
                boolean frame = "iframe".equals(dest) || "frame".equals(dest);
                if (!frame && dest != null && !dest.isEmpty()) return;
                String url = uri.toString();
                if (url.length() > 4096) return;
                v.evaluateJavascript("if (location.href.startsWith('" + HOME + "') && typeof weeFrameError==='function') " +
                    "weeFrameError(" + org.json.JSONObject.quote(url) + "," + frame + ")", null);
            }
            @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse response) {
                if (response.getStatusCode() >= 400) frameFailure(v, r);
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (!r.isForMainFrame()) {
                    frameFailure(v, r);
                    return;
                }
                v.setVisibility(View.INVISIBLE);
                Button retry = new Button(Main.this);
                retry.setText("Connection lost. Retry WeeMovies");
                retry.setOnClickListener(btn -> { root.removeView(btn); web.setVisibility(View.VISIBLE); web.loadUrl(HOME); });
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
                updateDisplay();
                // Keep WebView compositing during the fullscreen-to-PiP handoff.
                // The custom view is already above it and fills the window.
                root.addView(video, -1,-1);
                video.requestFocus();
                video.setSystemUiVisibility(5894);
                video.post(Main.this::updateMini);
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
        updateDisplay();
        web.setVisibility(View.VISIBLE);
        web.requestFocus();
        callback.onCustomViewHidden();
        updateMini();
    }
    @Override public boolean onSearchRequested() {
        if (video == null && web != null && web.getUrl() != null && web.getUrl().startsWith(HOME)
                && (getResources().getConfiguration().uiMode & Configuration.UI_MODE_TYPE_MASK)
                        == Configuration.UI_MODE_TYPE_TELEVISION) {
            web.evaluateJavascript("window.dispatchEvent(new Event('wee:search'))", null);
            return true;
        }
        return super.onSearchRequested();
    }
    @Override public void onBackPressed() {
        if (video != null) { exitVideo(); return; }
        web.evaluateJavascript("typeof weeBack==='function' && weeBack()", result -> {
            if (!"true".equals(result)) finish();
        });
    }
    // A visible PiP activity is paused. Suspend its WebView only when it actually disappears.
    @Override protected void onPause() {
        resumed = false;
        updateDisplay();
        if (!miniSupported) web.onPause();
        super.onPause();
    }
    @Override protected void onStop() {
        if (miniSupported) {
            stopped = true;
            enteringMini = false;
            inlinePlaying = false;
            armMini(false, null);
            miniEvent("stop");
            web.onPause();
        }
        super.onStop();
    }
    @Override protected void onStart() {
        super.onStart();
        stopped = false;
        if (miniSupported) web.onResume();
    }
    @Override protected void onResume() {
        super.onResume();
        enteringMini = false;
        resumed = true;
        updateDisplay();
        if (!miniSupported) web.onResume();
        else if (!isInPictureInPictureMode()) miniEvent("exit");
    }
    @Override protected void onDestroy() { root.removeView(web); web.destroy(); super.onDestroy(); }
}
