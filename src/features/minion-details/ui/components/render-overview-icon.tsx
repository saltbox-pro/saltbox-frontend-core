import { MatIcon, type MatIconProps } from "@saltbox/saltbox-frontend-common";

import styles from "./minion-overview.module.css";

export function renderOverviewIcon(icon: MatIconProps["icon"]) {
  return (
    <span aria-hidden className={styles.overviewIcon}>
      <MatIcon icon={icon} size="inherit" />
    </span>
  );
}
