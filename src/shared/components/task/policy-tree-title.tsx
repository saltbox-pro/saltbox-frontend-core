import type { PolicyCondition } from "@saltbox/saltbox-core-api-client";
import clsx from "clsx";
import type { ComponentProps } from "react";

import { PolicyConditionTag } from "./policy-condition-tag";
import styles from "./policy-tree-title.module.css";

type Props = ComponentProps<"span"> & {
  position: number;
  positionTitle: string;
  condition?: PolicyCondition | null;
};

export function PolicyTreeTitle({
  position,
  positionTitle,
  condition,
  className,
  children,
  ...props
}: Props) {
  return (
    <span {...props} className={clsx(styles.policyRowTitle, className)}>
      <span className={styles.policyPosition} title={positionTitle}>
        №{position}
      </span>
      <PolicyConditionTag condition={condition ?? null} />
      {children}
    </span>
  );
}
