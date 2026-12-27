// The sentence shown after "Back up now". Pure, so scripts/check-backup.ts can run it.

import type { TargetOutcome } from "./pipeline";

/** Dated backups in the app-owned folder. */
export const LOCAL_TARGET = "local";
/** The copy in Downloads, which an uninstall leaves in place. */
export const PUBLIC_TARGET = "public";
/** The Downloads folder as a file manager shows it. */
export const PUBLIC_BACKUP_FOLDER = "Downloads/WatchTime";

/**
 * Says where the backup is, and never lets a copy that an uninstall deletes
 * pass for one that it doesn't.
 */
export function describeRun(outcomes: TargetOutcome[]): { ok: boolean; text: string } {
  const local = outcomes.find((o) => o.id === LOCAL_TARGET);
  const copy = outcomes.find((o) => o.id === PUBLIC_TARGET);
  const localOk = local !== undefined && local.status !== "failed";

  if (copy && copy.status !== "failed") {
    const text =
      copy.status === "unchanged"
        ? `Nothing has changed. Your last copy is still in ${PUBLIC_BACKUP_FOLDER}.`
        : `Saved to ${PUBLIC_BACKUP_FOLDER}.`;
    return localOk ? { ok: true, text } : { ok: false, text: `${text} The copy in the app's own folder failed.` };
  }
  if (!localOk) {
    return { ok: false, text: `Backup failed: ${local?.status === "failed" ? local.error : "nothing was written."}` };
  }
  const inAppOnly = "Saved in the app only, and uninstalling deletes it.";
  if (copy?.status === "failed") {
    return { ok: false, text: `${inAppOnly} Couldn't save to ${PUBLIC_BACKUP_FOLDER}: ${copy.error}` };
  }
  return { ok: true, text: `${inAppOnly} Use Export backup for a copy you keep.` };
}
