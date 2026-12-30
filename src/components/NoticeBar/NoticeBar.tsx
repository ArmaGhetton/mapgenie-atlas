import { subscribeNotice, type Notice } from "@/common/notify";

import style from "./NoticeBar.module.scss";

const ICONS: Record<Notice["kind"], string> = {
  success: "✓",
  warning: "!",
  error: "✕",
};

/**
 * A permanent notice line at the bottom of the window. It is always present
 * (so the layout never jumps) and shows the latest notice centred, coloured
 * by kind; the notice hides itself after a few seconds. Long texts wrap onto
 * a second line instead of being cut off.
 */
export const NoticeBar = () => {
  const [notice, setNotice] = React.useState<Notice | null>(null);

  React.useEffect(() => subscribeNotice(setNotice), []);

  return (
    <div
      className={clsx(style.slot, notice && style[notice.kind])}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-notice={notice?.kind ?? "empty"}
      key={notice?.id ?? "empty"}
    >
      {notice ? (
        <>
          <span className={style.icon} aria-hidden="true">
            {ICONS[notice.kind]}
          </span>
          <span className={style.text} title={notice.message}>
            {notice.message}
          </span>
        </>
      ) : null}
    </div>
  );
};

namespace NoticeBar {
  export interface Props {}
}
