import { useEffect, type RefObject } from "react";

const FOCUSABLE = "a[href], button:not(:disabled), iframe, input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex='-1'])";

/**
 * Keyboard focus for a dialog that opens on top of another layer: it moves
 * into the dialog on opening, Tab cycles inside it, and closing returns it to
 * the control that opened the dialog. The dialog element needs tabIndex={-1}.
 */
export function useDialogFocus(dialogRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = dialog.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === dialog)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    dialog.addEventListener("keydown", onKeyDown);
    return () => {
      dialog.removeEventListener("keydown", onKeyDown);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [dialogRef]);
}
