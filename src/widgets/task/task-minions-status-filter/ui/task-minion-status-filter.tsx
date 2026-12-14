import { Flex } from "antd";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import {
  getTaskMinionStatusColor,
  getTaskMinionStatusLabelKey,
  includesPolicyClientStatuses,
  readTaskMinionsCount,
} from "saltbox-core/shared/components/minion-task-status";
import {
  type ExecutionMinionsCount,
  ExecutionKind,
  ExecutionMinionStatus,
} from "saltbox-core/shared/execution";

import styles from "./task-minion-status-filter.module.css";
import { TaskMinionsStatusFiltersButton } from "./task-minions-status-filters-button";

type TaskMinionsStatsProps = {
  counts: ExecutionMinionsCount;
  executionKind?: ExecutionKind | null;
  selectedCategory: ExecutionMinionStatus | null;
  onSelectCategory: (category: ExecutionMinionStatus | null) => void;
};

export function TaskMinionStatusFilter({
  counts,
  executionKind,
  selectedCategory,
  onSelectCategory,
}: TaskMinionsStatsProps) {
  const { t } = useTranslation();
  const showPolicyStatuses = includesPolicyClientStatuses(executionKind);
  const { total, pending, busy, blocked, unreachable, inWork, failed, success } =
    readTaskMinionsCount(counts);

  const statCards = useMemo(
    () => [
      {
        category: null as ExecutionMinionStatus | null,
        title: t("task.minions-nav.list-all"),
        value: total,
        color: "#262626",
      },
      {
        category: ExecutionMinionStatus.Success,
        title: t(getTaskMinionStatusLabelKey(ExecutionMinionStatus.Success)),
        value: success,
        color: getTaskMinionStatusColor(ExecutionMinionStatus.Success),
      },
      {
        category: ExecutionMinionStatus.Failed,
        title: t(getTaskMinionStatusLabelKey(ExecutionMinionStatus.Failed)),
        value: failed,
        color: getTaskMinionStatusColor(ExecutionMinionStatus.Failed),
      },
      {
        category: ExecutionMinionStatus.InWork,
        title: t(getTaskMinionStatusLabelKey(ExecutionMinionStatus.InWork)),
        value: inWork,
        color: getTaskMinionStatusColor(ExecutionMinionStatus.InWork),
      },
      {
        category: ExecutionMinionStatus.Busy,
        title: t(getTaskMinionStatusLabelKey(ExecutionMinionStatus.Busy)),
        value: busy,
        color: getTaskMinionStatusColor(ExecutionMinionStatus.Busy),
      },
      ...(showPolicyStatuses
        ? [
            {
              category: ExecutionMinionStatus.Blocked,
              title: t(getTaskMinionStatusLabelKey(ExecutionMinionStatus.Blocked)),
              value: blocked,
              color: getTaskMinionStatusColor(ExecutionMinionStatus.Blocked),
            },
            {
              category: ExecutionMinionStatus.Unreachable,
              title: t(getTaskMinionStatusLabelKey(ExecutionMinionStatus.Unreachable)),
              value: unreachable,
              color: getTaskMinionStatusColor(ExecutionMinionStatus.Unreachable),
            },
          ]
        : []),
      {
        category: ExecutionMinionStatus.Pending,
        title: t(getTaskMinionStatusLabelKey(ExecutionMinionStatus.Pending)),
        value: pending,
        color: getTaskMinionStatusColor(ExecutionMinionStatus.Pending),
      },
    ],
    [blocked, busy, failed, inWork, pending, showPolicyStatuses, success, total, unreachable, t]
  );

  return (
    <Flex className={styles.taskStatusFilter} wrap="wrap" gap={5}>
      {statCards.map((card) => (
        <TaskMinionsStatusFiltersButton
          {...card}
          key={card.category}
          total={total}
          selectedCategory={selectedCategory}
          onSelectCategory={onSelectCategory}
        />
      ))}
    </Flex>
  );
}
