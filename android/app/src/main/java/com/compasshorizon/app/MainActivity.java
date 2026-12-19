package com.compasshorizon.app;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Compass Horizon : affiche l'appli en ligne en plein écran, sans barre de navigateur. */
public class MainActivity extends Activity {
    static final String SITE = "https://utilisateur-git-hub24.github.io/compass-horizon/";
    static final String HOST = "utilisateur-git-hub24.github.io";
    static final int CHOIX_FICHIER = 1;

    WebView web;
    ValueCallback<Uri[]> rappelFichier;

    // Les sauvegardes (export JSON) sont créées par l'appli comme des liens « blob: ».
    // Ce petit script les récupère et les transmet à Android pour les enregistrer dans Téléchargements.
    static final String PONT_EXPORT =
        "(function(){if(window.__chPont)return;window.__chPont=1;var m={},o=URL.createObjectURL;" +
        "URL.createObjectURL=function(b){var u=o.call(URL,b);m[u]=b;return u};" +
        "var c=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){" +
        "var b=m[this.href];if(b&&this.download){var n=this.download,r=new FileReader();" +
        "r.onload=function(){CompassAndroid.enregistrer(n,r.result)};r.readAsText(b);return}" +
        "return c.call(this)}})();";

    @Override
    protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0B0E1B);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        web.addJavascriptInterface(new Pont(), "CompassAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/compass-horizon")) return false;
                // Liens externes (e-mail, sites) : ouverts dans l'appli adaptée.
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
                return true;
            }
            @Override
            public void onPageFinished(WebView v, String url) { v.evaluateJavascript(PONT_EXPORT, null); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> rappel, FileChooserParams p) {
                if (rappelFichier != null) rappelFichier.onReceiveValue(null);
                rappelFichier = rappel;
                try { startActivityForResult(p.createIntent(), CHOIX_FICHIER); }
                catch (Exception e) { rappelFichier = null; return false; }
                return true;
            }
        });

        Uri lien = getIntent() != null ? getIntent().getData() : null;
        if (etat != null) web.restoreState(etat);
        else web.loadUrl(lien != null ? lien.toString() : SITE);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

    @Override
    protected void onActivityResult(int code, int res, Intent data) {
        if (code == CHOIX_FICHIER && rappelFichier != null) {
            rappelFichier.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            rappelFichier = null;
        } else super.onActivityResult(code, res, data);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    class Pont {
        @JavascriptInterface
        public void enregistrer(String nom, String contenu) {
            String message;
            try {
                byte[] octets = contenu.getBytes(StandardCharsets.UTF_8);
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.MediaColumns.DISPLAY_NAME, nom);
                    cv.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                    cv.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    try (OutputStream os = getContentResolver().openOutputStream(u)) { os.write(octets); }
                    message = "Sauvegarde enregistrée dans Téléchargements : " + nom;
                } else {
                    File d = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    File f = new File(d, nom);
                    try (FileOutputStream os = new FileOutputStream(f)) { os.write(octets); }
                    message = "Sauvegarde enregistrée : " + f.getAbsolutePath();
                }
            } catch (Exception e) {
                message = "Impossible d'enregistrer la sauvegarde.";
            }
            final String m = message;
            runOnUiThread(() -> Toast.makeText(MainActivity.this, m, Toast.LENGTH_LONG).show());
        }
    }
}
