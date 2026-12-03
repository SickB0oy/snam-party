package com.snam.party;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Mise à jour intégrée : au démarrage, compare la version installée avec la dernière release GitHub
 * (fichier version.json), puis télécharge et installe le nouvel APK si l'utilisateur accepte.
 */
public class Updater {

    private final Activity act;
    private final Handler main = new Handler(Looper.getMainLooper());
    private File pendingApk;
    private boolean waitingPermission;
    private boolean busy;

    public Updater(Activity act) {
        this.act = act;
    }

    static File updateDir(Context c) {
        File d = null;
        if (Build.VERSION.SDK_INT < 24) d = c.getExternalFilesDir("update");
        if (d == null) d = new File(c.getCacheDir(), "update");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    private static int installedVersion() {
        return BuildConfig.VERSION_CODE;
    }

    /** Vérifie en arrière-plan. silent = pas de message si déjà à jour / hors ligne. */
    public void check(final boolean silent) {
        if (busy) return;
        busy = true;
        new Thread(new Runnable() {
            public void run() {
                try {
                    String json = new String(httpGet(BuildConfig.UPDATE_URL + "?t=" + System.currentTimeMillis()), "UTF-8");
                    JSONObject o = new JSONObject(json);
                    final int code = o.getInt("versionCode");
                    final String name = o.optString("versionName", String.valueOf(code));
                    final String apk = o.getString("apk");
                    final String notes = o.optString("notes", "");
                    main.post(new Runnable() {
                        public void run() {
                            busy = false;
                            if (code > installedVersion()) offer(code, name, apk, notes);
                            else if (!silent) toast("Snam Party est à jour (v" + BuildConfig.VERSION_NAME + ")");
                        }
                    });
                } catch (final Exception e) {
                    main.post(new Runnable() {
                        public void run() {
                            busy = false;
                            if (!silent) toast("Vérification impossible : " + e.getMessage());
                        }
                    });
                }
            }
        }, "snam-update-check").start();
    }

    private void offer(final int code, String name, final String apkUrl, String notes) {
        if (act.isFinishing()) return;
        String msg = "La version " + name + " est disponible (tu as la " + BuildConfig.VERSION_NAME + ").";
        if (notes.length() > 0) msg += "\n\n" + notes;
        msg += "\n\nInstaller maintenant ?";
        new AlertDialog.Builder(act, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("🚀 Mise à jour disponible")
                .setMessage(msg)
                .setPositiveButton("Mettre à jour", new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int w) {
                        download(code, apkUrl);
                    }
                })
                .setNegativeButton("Plus tard", null)
                .show();
    }

    private void download(final int code, final String apkUrl) {
        final AlertDialog progress = new AlertDialog.Builder(act, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Téléchargement…")
                .setMessage("0 %")
                .setCancelable(false)
                .show();
        new Thread(new Runnable() {
            public void run() {
                File dir = updateDir(act);
                File[] old = dir.listFiles();
                if (old != null) for (File f : old) f.delete();
                final File out = new File(dir, "snam-party-" + code + ".apk");
                try {
                    HttpURLConnection c = open(apkUrl);
                    int total = c.getContentLength();
                    InputStream in = c.getInputStream();
                    OutputStream os = new FileOutputStream(out);
                    byte[] buf = new byte[32768];
                    long done = 0;
                    int n, lastPct = -1;
                    while ((n = in.read(buf)) > 0) {
                        os.write(buf, 0, n);
                        done += n;
                        if (total > 0) {
                            final int pct = (int) (done * 100 / total);
                            if (pct != lastPct) {
                                lastPct = pct;
                                main.post(new Runnable() {
                                    public void run() {
                                        progress.setMessage(pct + " %");
                                    }
                                });
                            }
                        }
                    }
                    os.close();
                    in.close();
                    c.disconnect();
                    out.setReadable(true, false);
                    main.post(new Runnable() {
                        public void run() {
                            progress.dismiss();
                            install(out);
                        }
                    });
                } catch (final IOException e) {
                    main.post(new Runnable() {
                        public void run() {
                            progress.dismiss();
                            toast("Échec du téléchargement : " + e.getMessage());
                        }
                    });
                }
            }
        }, "snam-update-download").start();
    }

    private void install(File apk) {
        if (Build.VERSION.SDK_INT >= 26 && !act.getPackageManager().canRequestPackageInstalls()) {
            pendingApk = apk;
            askPermission();
            return;
        }
        Intent i = new Intent(Intent.ACTION_VIEW);
        if (Build.VERSION.SDK_INT >= 24) {
            i.setDataAndType(ApkProvider.uriFor(apk), ApkProvider.MIME);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } else {
            i.setDataAndType(Uri.fromFile(apk), ApkProvider.MIME);
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            act.startActivity(i);
        } catch (ActivityNotFoundException e) {
            toast("Impossible d'ouvrir l'installateur Android.");
        }
    }

    private void askPermission() {
        new AlertDialog.Builder(act, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Une autorisation est nécessaire")
                .setMessage("Pour se mettre à jour, Snam Party doit avoir le droit d'installer des applications.\n\n"
                        + "Sur l'écran suivant, active l'option pour Snam Party, puis reviens avec la touche Retour.")
                .setPositiveButton("Ouvrir les réglages", new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int w) {
                        waitingPermission = true;
                        try {
                            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                    Uri.parse("package:" + act.getPackageName()));
                            act.startActivity(i);
                        } catch (ActivityNotFoundException e) {
                            try {
                                act.startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS));
                            } catch (ActivityNotFoundException e2) {
                                waitingPermission = false;
                                toast("Active « Sources inconnues » pour Snam Party dans les réglages de la TV.");
                            }
                        }
                    }
                })
                .setNegativeButton("Annuler", null)
                .show();
    }

    /** À appeler depuis onResume : reprend l'installation après avoir donné l'autorisation. */
    public void onResume() {
        if (!waitingPermission || pendingApk == null) return;
        waitingPermission = false;
        if (Build.VERSION.SDK_INT >= 26 && act.getPackageManager().canRequestPackageInstalls()) {
            install(pendingApk);
        } else {
            toast("Autorisation non accordée : mise à jour annulée.");
        }
    }

    private void toast(String s) {
        Toast.makeText(act, s, Toast.LENGTH_LONG).show();
    }

    private static HttpURLConnection open(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(20000);
        c.setInstanceFollowRedirects(true);
        c.setRequestProperty("User-Agent", "SnamParty/" + BuildConfig.VERSION_NAME);
        int code = c.getResponseCode();
        if (code >= 300 && code < 400) { // redirection non suivie automatiquement
            String loc = c.getHeaderField("Location");
            c.disconnect();
            if (loc == null) throw new IOException("Redirection invalide");
            return open(loc);
        }
        if (code != 200) throw new IOException("HTTP " + code);
        return c;
    }

    private static byte[] httpGet(String url) throws IOException {
        HttpURLConnection c = open(url);
        InputStream in = c.getInputStream();
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
        in.close();
        c.disconnect();
        return bos.toByteArray();
    }
}
