package com.snam.party;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import com.snam.party.server.PartyServer;

import java.io.IOException;
import java.io.InputStream;

/**
 * Écran principal : lance le serveur local puis affiche l'écran de jeu (page web TV) en plein écran.
 */
public class MainActivity extends Activity {

    private static final int PORT = 8080;

    private PartyServer server;
    private Updater updater;
    private WebView webView;
    private final Handler main = new Handler(Looper.getMainLooper());
    private long lastBackPress;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.BLACK);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        // Pas de zoom automatique de la WebView : la page gère elle-même sa mise à l'échelle (1920×1080 → écran).
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100); // ignore la taille de police système de la TV
        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient());
        webView.setInitialScale(0);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);
        setContentView(webView);
        hideSystemUi();

        // Mise à jour intégrée : vérification discrète au démarrage + bouton depuis l'écran TV
        updater = new Updater(this);
        webView.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void checkUpdate() {
                main.post(new Runnable() {
                    public void run() {
                        updater.check(false);
                    }
                });
            }

            @JavascriptInterface
            public String version() {
                return BuildConfig.VERSION_NAME;
            }
        }, "SnamApp");
        main.postDelayed(new Runnable() {
            public void run() {
                updater.check(true);
            }
        }, 4000);

        final AssetManager am = getAssets();
        new Thread(new Runnable() {
            public void run() {
                try {
                    server = new PartyServer(new PartyServer.AssetSource() {
                        public InputStream open(String path) throws IOException {
                            return am.open(path);
                        }
                    });
                    final int port = server.start(PORT);
                    main.post(new Runnable() {
                        public void run() {
                            webView.loadUrl("http://127.0.0.1:" + port + "/tv/");
                            webView.requestFocus();
                        }
                    });
                } catch (final IOException e) {
                    main.post(new Runnable() {
                        public void run() {
                            Toast.makeText(MainActivity.this, "Impossible de démarrer le serveur : " + e.getMessage(),
                                    Toast.LENGTH_LONG).show();
                        }
                    });
                }
            }
        }, "snam-start").start();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    @SuppressWarnings("deprecation")
    private void hideSystemUi() {
        View decor = getWindow().getDecorView();
        int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN;
        if (Build.VERSION.SDK_INT >= 19) flags |= View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
        decor.setSystemUiVisibility(flags);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            long now = System.currentTimeMillis();
            if (now - lastBackPress < 2500) {
                finish();
            } else {
                lastBackPress = now;
                Toast.makeText(this, "Appuie encore sur Retour pour quitter", Toast.LENGTH_SHORT).show();
            }
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        if (updater != null) updater.onResume();
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (server != null) server.stop();
        if (webView != null) webView.destroy();
        super.onDestroy();
    }
}
