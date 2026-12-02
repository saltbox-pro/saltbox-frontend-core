import type { JobReturnModel } from "@saltbox/saltbox-core-api-client";
import { Flex, Skeleton, Typography } from "antd";
import { useTranslation } from "react-i18next";

import type { JobReturnContentStatus } from "../types/status";
import {
  extractStringValue,
  getShortJobReturnOutput,
  getTopLevelRunNumBlocks,
  isJobReturnDataExplicitlyEmpty,
  isJobReturnResultMissing,
  isSimpleBooleanData,
  isSimpleStringData,
  resolveJobReturnContentStatus,
  sortJobReturnOutputByRunNumIfPresent,
} from "../utils/job-return-utils";

import { JobReturnContent } from "./job-return-content";
import { JobReturnJsonBlock } from "./job-return-json-block";
import styles from "./job-return-output.module.css";

export interface JobReturnOutputProps {
  jobReturn?: JobReturnModel | null;
  isFullOutput?: boolean;
  inProcess?: boolean;
}

export function JobReturnOutput({ isFullOutput, jobReturn, inProcess }: JobReturnOutputProps) {
  const { t } = useTranslation();

  const rawDataToShow = isFullOutput ? jobReturn : getShortJobReturnOutput(jobReturn);
  const dataToShow = sortJobReturnOutputByRunNumIfPresent(rawDataToShow);
  const { status, success } = jobReturn ?? {};
  const isWaiting = status === "waiting" || inProcess;

  const contentStatus: JobReturnContentStatus = isWaiting
    ? "unknown"
    : success
      ? "success"
      : "failed";
  const shouldHideNoExecutionForFullOutput = Boolean(
    isFullOutput && !isWaiting && isJobReturnDataExplicitlyEmpty(jobReturn)
  );
  const shouldTreatUndefinedDataAsNoResult = Boolean(
    !isFullOutput && !isWaiting && jobReturn?.data === undefined
  );

  const renderValue = (value: unknown, valueStatus: JobReturnContentStatus) => {
    if (isSimpleStringData(value)) {
      return <JobReturnContent status={valueStatus}>{extractStringValue(value)}</JobReturnContent>;
    }

    if (isSimpleBooleanData(value)) {
      return <JobReturnContent status={valueStatus}>{value ? "True" : "False"}</JobReturnContent>;
    }

    return (
      <JobReturnContent status={valueStatus} isPrimitive={false}>
        <JobReturnJsonBlock src={value} />
      </JobReturnContent>
    );
  };

  if (
    (isJobReturnResultMissing(jobReturn) || shouldTreatUndefinedDataAsNoResult || inProcess) &&
    !shouldHideNoExecutionForFullOutput
  ) {
    const labelKey = isWaiting
      ? "job-return.waiting-client-response"
      : "job-return.no-execution-result";

    return (
      <JobReturnContent status="unknown" isPrimitive={false}>
        <Flex align="center" gap={12}>
          {isWaiting && <Skeleton.Input size="small" active />}

          <Typography.Text type="secondary">{t(labelKey)}</Typography.Text>
        </Flex>
      </JobReturnContent>
    );
  }

  const blocks = getTopLevelRunNumBlocks(dataToShow);
  if (blocks) {
    return (
      <Flex vertical gap={8} className={styles.blocksContainer}>
        {blocks.map(({ title, value, runNum }, idx) => {
          const blockStatus = resolveJobReturnContentStatus(value, contentStatus, status);

          return (
            <Flex
              key={`${runNum ?? "x"}-${title ?? idx}`}
              vertical
              gap={6}
              className={styles.blockItem}
            >
              {title && (
                <Typography.Text strong className={styles.blockTitle}>
                  {title}
                </Typography.Text>
              )}
              {renderValue(value, blockStatus)}
            </Flex>
          );
        })}
      </Flex>
    );
  }

  return renderValue(dataToShow, contentStatus);
}
