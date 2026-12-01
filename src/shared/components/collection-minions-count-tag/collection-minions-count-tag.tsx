import { Tag } from "antd";
import clsx from "clsx";
import { useTranslation } from "react-i18next";

import styles from "./collection-minions-count-tag.module.css";

type CollectionMinionsCountTagProps = {
  count: number;
  className?: string;
  label?: string;
};

export function CollectionMinionsCountTag({
  count,
  className,
  label,
}: CollectionMinionsCountTagProps) {
  const { t } = useTranslation();
  const resolvedLabel = label ?? t("collection.clients-count", { count });

  return (
    <Tag
      bordered
      className={clsx(styles.tag, className)}
      title={resolvedLabel}
      aria-label={resolvedLabel}
    >
      {count}
    </Tag>
  );
}
