import { Flex } from "antd";
import clsx from "clsx";
import type { PropsWithChildren, ReactNode } from "react";

import styles from "./job-return-content.module.css";

export interface JobSubContentProps extends PropsWithChildren {
  actions?: ReactNode;
  isPrimitive?: boolean;
  status: "failed" | "success" | "unknown" | null | undefined;
}

export function JobReturnContent({
  isPrimitive = true,
  status = "unknown",
  children,
  actions,
}: JobSubContentProps) {
  const content = (
    <Flex align="center" className={clsx(styles.jobReturn, styles[`jobReturn_${status}`])}>
      {isPrimitive ? <pre>{children}</pre> : children}
    </Flex>
  );
  if (!actions) return content;

  return (
    <div className={styles.withActions}>
      <div className={styles.actions}>{actions}</div>
      {content}
    </div>
  );
}
