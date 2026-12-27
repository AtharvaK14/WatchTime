package com.indie.watchtime.backup;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import androidx.annotation.RequiresApi;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Downloads/WatchTime, the one place a backup survives the app being
 * uninstalled without the user choosing a folder.
 *
 * Goes through MediaStore, which from Android 10 lets an app add files to
 * Downloads with no permission. It also only shows an app the files it added
 * itself, and an uninstall ends that ownership. So after a reinstall the
 * earlier copies are still in the folder, but nothing here can list, replace
 * or prune them. They are restored through the file picker.
 */
@RequiresApi(Build.VERSION_CODES.Q)
final class PublicBackupFolder {

    // The trailing slash is how MediaStore stores the value, and the query compares it exactly.
    private static final String FOLDER = Environment.DIRECTORY_DOWNLOADS + "/WatchTime/";
    private static final Uri COLLECTION = MediaStore.Downloads.EXTERNAL_CONTENT_URI;

    private final ContentResolver resolver;

    PublicBackupFolder(Context context) {
        resolver = context.getContentResolver();
    }

    List<String> list() throws IOException {
        List<String> names = new ArrayList<>();
        try (Cursor cursor = query(MediaStore.MediaColumns.RELATIVE_PATH + "=?", FOLDER)) {
            while (cursor.moveToNext()) names.add(cursor.getString(1));
        }
        return names;
    }

    void write(String name, String data) throws IOException {
        Uri existing = find(name);
        if (existing != null) resolver.delete(existing, null, null);

        ContentValues values = nameValues(name);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, FOLDER);
        Uri uri = resolver.insert(COLLECTION, values);
        if (uri == null) throw new IOException("Android would not create a file in Downloads.");
        try (OutputStream out = resolver.openOutputStream(uri, "w")) {
            if (out == null) throw new IOException("Android would not open the new file in Downloads.");
            out.write(data.getBytes(StandardCharsets.UTF_8));
        } catch (IOException | RuntimeException e) {
            resolver.delete(uri, null, null);
            throw e;
        }
    }

    String read(String name) throws IOException {
        try (InputStream in = resolver.openInputStream(require(name))) {
            if (in == null) throw new IOException("Android would not open the file in Downloads.");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[64 * 1024];
            int count;
            while ((count = in.read(buffer)) != -1) out.write(buffer, 0, count);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    void rename(String from, String to) throws IOException {
        if (find(to) != null) throw new IOException("A file with that name is already in Downloads.");
        Uri uri = require(from);
        resolver.update(uri, nameValues(to), null, null);
        // A file this app cannot see may hold the name already. MediaStore then
        // either refuses or picks another name, so the result is checked.
        if (find(to) == null) {
            if (find(from) == null) resolver.update(uri, nameValues(from), null, null);
            throw new IOException("Android would not give the file its final name in Downloads.");
        }
    }

    void remove(String name) throws IOException {
        if (resolver.delete(require(name), null, null) == 0) {
            throw new IOException("Android would not delete the file in Downloads.");
        }
    }

    // The type has to agree with the extension, or MediaStore appends one of its own to the name.
    private static ContentValues nameValues(String name) {
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, name.endsWith(".json") ? "application/json" : "application/octet-stream");
        return values;
    }

    private Uri require(String name) throws IOException {
        Uri uri = find(name);
        if (uri == null) throw new IOException("File does not exist in Downloads: " + name);
        return uri;
    }

    private Uri find(String name) throws IOException {
        String where = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + "=?";
        try (Cursor cursor = query(where, FOLDER, name)) {
            return cursor.moveToFirst() ? ContentUris.withAppendedId(COLLECTION, cursor.getLong(0)) : null;
        }
    }

    private Cursor query(String where, String... args) throws IOException {
        String[] columns = { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME };
        Cursor cursor = resolver.query(COLLECTION, columns, where, args, null);
        if (cursor == null) throw new IOException("The Downloads folder is not available right now.");
        return cursor;
    }
}
