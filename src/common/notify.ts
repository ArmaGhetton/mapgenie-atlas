/**
 * In-app notifications shown in a permanent line at the bottom of the window
 * (popup and data manager) instead of floating toasts. The line itself is
 * always present (so the layout never jumps); the latest notice shows in it
 * for a few seconds, then hides itself, or is replaced by a newer notice.
 */
export type NoticeKind = "success" | "warning" | "error";

export interface Notice {
  id: number;
  kind: NoticeKind;
  message: string;
}

/** How long a notice stays in the line before hiding itself. */
export const NOTICE_AUTO_HIDE_MS = 6000;

let current: Notice | null = null;
let nextId = 1;
let timer: number | undefined;

const listeners = new Set<(notice: Notice | null) => void>();

const emit = () => {
  for (const listener of listeners) listener(current);
};

const clearTimer = () => {
  if (timer !== undefined) {
    window.clearTimeout(timer);
    timer = undefined;
  }
};

export const dismissNotice = () => {
  clearTimer();
  if (!current) return;
  current = null;
  emit();
};

const show = (kind: NoticeKind, message: string) => {
  current = { id: nextId++, kind, message };
  emit();

  clearTimer();
  timer = window.setTimeout(() => {
    timer = undefined;
    dismissNotice();
  }, NOTICE_AUTO_HIDE_MS);
};

export const subscribeNotice = (listener: (notice: Notice | null) => void) => {
  listeners.add(listener);
  listener(current);

  return () => {
    listeners.delete(listener);
  };
};

export const getNotice = () => current;

/**
 * Drop-in replacement for react-redux-toastr's `toastr`: existing code keeps
 * calling toastr.error(title, message) / success / warning, and only the
 * message is rendered in the bottom line. The title is not shown because the
 * background colour already tells the kind of the notice.
 */
export const toastr = {
  error: (_title: string, message: string) => show("error", message),
  success: (_title: string, message: string) => show("success", message),
  warning: (_title: string, message: string) => show("warning", message),
};
