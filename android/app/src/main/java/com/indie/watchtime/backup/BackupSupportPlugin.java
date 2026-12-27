package com.indie.watchtime.backup;

import android.app.KeyguardManager;
import android.content.Context;
import android.os.Build;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.IOException;

/**
 * The native half of src/lib/autoBackup/native.ts: file operations in the
 * public backup folder (PublicBackupFolder), and one question - can Android
 * encrypt this app's backup end to end right now?
 *
 * Android's backup is end-to-end encrypted "on devices running Android 9 or
 * higher as long as the user has enabled backup ... and has set a screen
 * lock" (developer.android.com/identity/data/autobackup). The API keys file
 * is only written while that holds, because the Android 12+ backup rules have
 * no per-file way to say "only if encrypted" - the older rules
 * (res/xml-v28/backup_rules.xml) do, and use it as well.
 *
 * Whether backup itself is switched on is not visible to apps, and does not
 * matter here: with backup off, nothing leaves the device at all.
 */
@CapacitorPlugin(name = "WatchTimeBackup")
public class BackupSupportPlugin extends Plugin {

    @PluginMethod
    public void encryptionAvailable(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", endToEndEncryptionPossible(getContext()));
        call.resolve(result);
    }

    /** Android 10 and later. Before that, writing to Downloads needs a storage permission the app does not ask for. */
    @PluginMethod
    public void publicFolderAvailable(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q);
        call.resolve(result);
    }

    @PluginMethod
    public void publicList(PluginCall call) {
        withPublicFolder(call, folder -> new JSObject().put("names", new JSArray(folder.list())));
    }

    @PluginMethod
    public void publicWrite(PluginCall call) {
        withPublicFolder(call, folder -> {
            folder.write(argument(call, "name"), argument(call, "data"));
            return new JSObject();
        });
    }

    @PluginMethod
    public void publicRead(PluginCall call) {
        withPublicFolder(call, folder -> new JSObject().put("data", folder.read(argument(call, "name"))));
    }

    @PluginMethod
    public void publicRename(PluginCall call) {
        withPublicFolder(call, folder -> {
            folder.rename(argument(call, "from"), argument(call, "to"));
            return new JSObject();
        });
    }

    @PluginMethod
    public void publicRemove(PluginCall call) {
        withPublicFolder(call, folder -> {
            folder.remove(argument(call, "name"));
            return new JSObject();
        });
    }

    private interface FolderTask {
        JSObject run(PublicBackupFolder folder) throws IOException;
    }

    /** Runs one operation and turns anything it throws into a rejection, which the backup pipeline handles. */
    private void withPublicFolder(PluginCall call, FolderTask task) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.reject("Saving to Downloads needs Android 10 or later.");
            return;
        }
        try {
            call.resolve(task.run(new PublicBackupFolder(getContext())));
        } catch (IOException | RuntimeException e) {
            call.reject(e.getMessage() != null ? e.getMessage() : e.toString(), e);
        }
    }

    private static String argument(PluginCall call, String name) throws IOException {
        String value = call.getString(name);
        if (value == null) throw new IOException("Missing argument: " + name);
        return value;
    }

    static boolean endToEndEncryptionPossible(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return false;
        KeyguardManager keyguard = (KeyguardManager) context.getSystemService(Context.KEYGUARD_SERVICE);
        return keyguard != null && keyguard.isDeviceSecure();
    }
}
