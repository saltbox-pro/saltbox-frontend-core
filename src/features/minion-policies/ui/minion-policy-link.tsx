import clsx from "clsx";
import type { ReactNode } from "react";

import styles from "./minion-policies-tab.module.css";

interface MinionPolicyLinkProps {
  assignmentId: string;
  onOpen: (assignmentId: string) => void;
  className?: string;
  children: ReactNode;
}

export function MinionPolicyLink({
  assignmentId,
  onOpen,
  className,
  children,
}: MinionPolicyLinkProps) {
  return (
    <button
      type="button"
      data-policy-assignment={assignmentId}
      className={clsx(styles.policyLink, className)}
      onClick={() => onOpen(assignmentId)}
    >
      {children}
    </button>
  );
}
