import { DownOutlined } from "@ant-design/icons";
import { BaseActionButton, CopyToClipboardButton } from "@saltbox/saltbox-frontend-common";
import { Flex } from "antd";
import clsx from "clsx";
import { useState, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import ReactJson from "react-json-view";

import { JobReturnContent, type JobSubContentProps } from "./job-return-content";
import styles from "./job-return-json-block.module.css";

export interface JobReturnJsonBlockProps {
  src: unknown;
  status?: JobSubContentProps["status"];
  initialCollapsed?: boolean | number;
}

export function JobReturnJsonBlock({ src, initialCollapsed = 1, status }: JobReturnJsonBlockProps) {
  const jsonSrc = typeof src === "object" && src !== null ? src : { result: src };
  const copyText = JSON.stringify(jsonSrc, null, 2);

  return (
    <JobReturnJsonBlockView
      key={`${copyText}:${String(initialCollapsed)}`}
      status={status}
      jsonSrc={jsonSrc}
      copyText={copyText}
      initialCollapsed={initialCollapsed}
    />
  );
}

function JobReturnJsonBlockView({
  jsonSrc,
  status,
  copyText,
  initialCollapsed,
}: {
  status?: JobSubContentProps["status"];
  jsonSrc: object;
  copyText: string;
  initialCollapsed: boolean | number;
}) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const isFullyExpanded = collapsed === false;
  const restoreCollapsed = initialCollapsed === false ? 1 : initialCollapsed;

  const handleToggleCollapse = (event: MouseEvent<HTMLElement>) => {
    event.stopPropagation();
    setCollapsed(isFullyExpanded ? restoreCollapsed : false);
  };

  const actions = (
    <>
      <CopyToClipboardButton text={copyText} title={t("job-return.copy-response")} />
      <BaseActionButton
        icon={
          <span
            className={clsx(styles.collapseIcon, !isFullyExpanded && styles.collapseIconClosed)}
          >
            <DownOutlined />
          </span>
        }
        title={t(isFullyExpanded ? "job-return.collapse-default" : "job-return.expand-all")}
        onClick={handleToggleCollapse}
      />
    </>
  );
  const tree = (
    <ReactJson
      key={String(collapsed)}
      displayDataTypes={false}
      enableClipboard={false}
      name={false}
      displayObjectSize={false}
      src={jsonSrc}
      collapsed={collapsed}
    />
  );
  if (status !== undefined) {
    return (
      <JobReturnContent status={status} isPrimitive={false} actions={actions}>
        {tree}
      </JobReturnContent>
    );
  }
  return (
    <div className={styles.root}>
      <Flex gap={8} wrap="wrap" className={styles.toolbar}>
        {actions}
      </Flex>
      {tree}
    </div>
  );
}
