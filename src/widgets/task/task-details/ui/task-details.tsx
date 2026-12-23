import {
  EMPTY_VALUE,
  InfoDescriptions,
  type InfoDescriptionsProps,
} from "@saltbox/saltbox-frontend-common";
import { Alert, Flex, Typography } from "antd";
import { type ReactNode, useMemo } from "react";
import { useTranslation } from "react-i18next";
import ReactJson from "react-json-view";

import { CollectionAppliedFilterPopover } from "saltbox-core/shared/components/collection-applied-filter-popover";
import { ExecutionKind } from "saltbox-core/shared/execution";
import { formatDurationDisplay } from "saltbox-core/shared/utils/duration-display";
import { formatTtlDisplay } from "saltbox-core/shared/utils/job-ttl-utils";
import { createObjectMemoizer } from "saltbox-core/shared/utils/memoize-object";

import type { TaskDetailsData } from "../type/task-details-data";

import styles from "./task-details.module.css";

const { Paragraph, Text } = Typography;

export type TaskDetailsProps = {
  data: TaskDetailsData;
  showTargetMinions?: boolean;
  templateInfoExtraItems?: InfoDescriptionsProps["items"];
  policyPosition?: ReactNode;
};

const memoize = createObjectMemoizer();

export function TaskDetails({
  data,
  showTargetMinions = true,
  templateInfoExtraItems,
  policyPosition,
}: TaskDetailsProps) {
  const { t } = useTranslation();
  const { policyDescription, template, parameters, system, target, pillars } = data;
  const isPolicy = system.executionKind === ExecutionKind.Policy;
  const neverActiveMinionsCount = target.neverActiveMinionsCount ?? 0;
  const entityType = t(isPolicy ? "task.type-policy-genitive" : "task.type-classic-genitive");

  const templateParams = useMemo<InfoDescriptionsProps["items"]>(() => {
    const entries = Object.entries(parameters || {}).filter(([key]) => key !== "mods");

    return entries.map(([key, value]) => ({
      key,
      label: key,
      children:
        typeof value === "object" && value !== null ? (
          <Flex vertical className={styles.objectContent}>
            <ReactJson
              src={value}
              displayDataTypes={false}
              displayObjectSize={false}
              name={false}
              collapsed={3}
              enableClipboard={false}
            />
          </Flex>
        ) : (
          String(value)
        ),
    }));
  }, [parameters]);

  const templateInfo = useMemo<InfoDescriptionsProps["items"]>(() => {
    const baseItems: InfoDescriptionsProps["items"] = [
      {
        label: t("task.details.template-title"),
        children: template.title,
      },
      {
        label: t("task.details.template-function"),
        children: template.saltFunction,
      },
    ];

    if (policyDescription !== undefined) {
      baseItems.unshift({
        label: t("execution.filter-fields.description"),
        children: policyDescription,
        styles: { content: { whiteSpace: "pre-wrap", overflowWrap: "anywhere" } },
      });
    }

    return [...baseItems, ...templateParams, ...(templateInfoExtraItems ?? [])];
  }, [
    t,
    policyDescription,
    template.saltFunction,
    template.title,
    templateInfoExtraItems,
    templateParams,
  ]);

  const systemParams = useMemo<InfoDescriptionsProps["items"]>(
    () => [
      {
        label: t("task.details.batch-size"),
        children: system.batchSize === 0 ? t("task.details.no-batching") : system.batchSize,
      },
      {
        label: t("task.details.max-parallel-jobs"),
        children: system.maxParallelJobs,
      },
      {
        label: t("task.details.max-retries"),
        children: system.maxRetries,
      },
      {
        label: t("task.details.retry-delay"),
        children:
          system.retryDelay == null ? EMPTY_VALUE : formatDurationDisplay(system.retryDelay, t),
      },
      ...(system.ttlJobs != null
        ? [
            {
              label: t("task.details.ttl-jobs"),
              children: formatTtlDisplay(system.ttlJobs, t),
            },
          ]
        : []),
      {
        label: t(isPolicy ? "policy-create.ttl-task" : "task-create.ttl-task"),
        children:
          system.ttlTask != null
            ? formatTtlDisplay(system.ttlTask, t)
            : t("task.ttl-task-unlimited"),
      },
    ],
    [
      isPolicy,
      system.batchSize,
      system.maxParallelJobs,
      system.maxRetries,
      system.retryDelay,
      system.ttlJobs,
      system.ttlTask,
      t,
    ]
  );

  const pillarsInfo = useMemo<InfoDescriptionsProps["items"]>(() => {
    return Object.entries(pillars ?? {}).map(([key, value]) => ({
      key,
      label: key,
      children:
        typeof value === "object" && value !== null ? (
          <Flex vertical className={styles.objectContent}>
            <ReactJson
              src={value}
              displayDataTypes={false}
              displayObjectSize={false}
              name={false}
              collapsed={3}
              enableClipboard={false}
            />
          </Flex>
        ) : (
          String(value)
        ),
    }));
  }, [pillars]);

  const targetInfo = useMemo<InfoDescriptionsProps["items"]>(() => {
    const getTargetMinionsInfo = () => {
      const { minions } = target;
      if (minions?.length) {
        const renderMinionIds = () =>
          minions.map(({ minion_id, salt_master }, i) => (
            <span key={JSON.stringify([minion_id, salt_master])} className={styles.minionId}>
              {minion_id} ({salt_master}){i < minions.length - 1 ? <>,&nbsp;</> : null}
            </span>
          ));

        return (
          <Paragraph
            className={styles.minionList}
            ellipsis={{
              rows: 4,
              tooltip: {
                title: <span>{renderMinionIds()}</span>,
                classNames: memoize({
                  root: styles.minionTooltipRoot,
                  body: styles.minionTooltipBody,
                }),
              },
            }}
          >
            {renderMinionIds()}
          </Paragraph>
        );
      }

      if (!target.isQueryBased) {
        return t("task.details.no-query-selection");
      }

      return (
        <Flex align="center" gap={5}>
          <span>{t("task.details.query-based-selection")}</span>

          <CollectionAppliedFilterPopover
            query={target.userQuery}
            filterSchema={target.userQueryFilterSchema}
          />
        </Flex>
      );
    };

    const items: InfoDescriptionsProps["items"] = [
      {
        label: t("task.details.collection"),
        children: target?.collection,
      },
    ];

    if (showTargetMinions) {
      items.push({
        label: t("task.details.target-minions"),
        children: getTargetMinionsInfo(),
      });
    }

    return items;
  }, [t, target, showTargetMinions]);

  return (
    <Flex vertical gap="large">
      <InfoDescriptions title={t("task.details.template-info")} items={templateInfo} />

      {pillarsInfo?.length > 0 && (
        <InfoDescriptions title={t("task.details.pillars")} items={pillarsInfo} />
      )}

      <InfoDescriptions title={t("task.details.system-parameters")} items={systemParams} />

      {policyPosition}

      <InfoDescriptions
        title={t("task.details.target-info")}
        notice={
          neverActiveMinionsCount > 0 && (
            <Alert
              type="warning"
              showIcon
              message={
                <Flex vertical>
                  <Text strong>
                    {t("task.details.never-active-minions-warning.title", { entityType })}
                  </Text>
                  <Text>
                    {t("task.details.never-active-minions-warning.description", { entityType })}
                  </Text>
                  <Text strong>
                    {t("task.details.never-active-minions-warning.count", {
                      count: neverActiveMinionsCount,
                    })}
                  </Text>
                </Flex>
              }
            />
          )
        }
        items={targetInfo}
      />
    </Flex>
  );
}
