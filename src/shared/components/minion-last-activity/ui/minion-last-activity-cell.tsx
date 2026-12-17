import { RelativeTime } from "@saltbox/saltbox-frontend-common";
import type { ConfigType } from "dayjs";
import type { ReactElement } from "react";

import type { MinionActivityStatus } from "saltbox-core/shared/helpers/minion-activity";

import { MinionActivityBadge } from "./minion-activity-badge";
import styles from "./minion-last-activity-cell.module.css";

export type MinionLastActivityCellProps = {
  date: ConfigType | null | undefined;
  status: MinionActivityStatus;
  fallback?: ReactElement;
};

export function MinionLastActivityCell({ date, status, fallback }: MinionLastActivityCellProps) {
  return (
    <>
      <span className={styles.lastActivityBadge}>
        <MinionActivityBadge status={status} />
      </span>
      <RelativeTime date={date} fallback={fallback} />
    </>
  );
}
