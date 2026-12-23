package io.github.hob32.weemovies;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.view.*;
import android.webkit.*;
import android.widget.*;

public final class Main extends Activity {
    private static final String HOME = "https://hob32.github.io/MOV732/";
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
        s.setUserAgentString(s.getUserAgentString() + (tv ? " WeeMoviesTV" : " WeeMoviesApp"));
        web.setWebViewClient(new WebViewClient() {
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
