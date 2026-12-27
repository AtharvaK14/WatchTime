// Typed proxy for BackupSupportPlugin.java.

import { registerPlugin } from "@capacitor/core";
import type { BackupStore } from "./pipeline";

interface BackupSupportPlugin {
  encryptionAvailable(): Promise<{ available: boolean }>;
  publicFolderAvailable(): Promise<{ available: boolean }>;
  publicList(): Promise<{ names: string[] }>;
  publicWrite(options: { name: string; data: string }): Promise<void>;
  publicRead(options: { name: string }): Promise<{ data: string }>;
  publicRename(options: { from: string; to: string }): Promise<void>;
  publicRemove(options: { name: string }): Promise<void>;
}

const BackupSupport = registerPlugin<BackupSupportPlugin>("WatchTimeBackup");

/**
 * Whether Android can encrypt the app's backup end to end (Android 9+ with
 * a screen lock). False when it cannot be determined, so the API keys are
 * left out rather than risked.
 */
export async function backupEncryptionAvailable(): Promise<boolean> {
  try {
    return (await BackupSupport.encryptionAvailable()).available;
  } catch {
    return false;
  }
}

/** Whether backups can be saved to Downloads without a permission (Android 10+). */
export async function publicFolderAvailable(): Promise<boolean> {
  try {
    return (await BackupSupport.publicFolderAvailable()).available;
  } catch {
    return false;
  }
}

/**
 * Downloads/WatchTime, which an uninstall leaves in place. Lists only what
 * this install wrote, so pruning can never reach a copy from an earlier one
 * (PublicBackupFolder.java).
 */
export const publicFolderStore: BackupStore = {
  list: async () => (await BackupSupport.publicList()).names,
  write: (name, data) => BackupSupport.publicWrite({ name, data }),
  read: async (name) => (await BackupSupport.publicRead({ name })).data,
  rename: (from, to) => BackupSupport.publicRename({ from, to }),
  remove: (name) => BackupSupport.publicRemove({ name }),
};
