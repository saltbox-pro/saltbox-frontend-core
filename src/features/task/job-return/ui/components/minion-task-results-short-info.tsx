import { type TaskMinionListResponse, TaskMinionStatus } from "@saltbox/saltbox-core-api-client";
import {
  InfoDescriptions,
  type InfoDescriptionsProps,
  formatTimeByUserTZ,
} from "@saltbox/saltbox-frontend-common";
import { Flex } from "antd";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { MinionTaskStatus } from "saltbox-core/shared/components/minion-task-status";
import {
  MinionTaskRestartFailedButton,
  type MinionTaskRestartFailedButtonProps,
} from "saltbox-core/widgets/task/minion-task-restart-failed-button";

import styles from "./minion-task-results-short-info.module.css";

interface MinionTaskResultsShortInfoProps {
  status: TaskMinionListResponse["status"];
  startLastDt: TaskMinionListResponse["start_last_dt"];
  finishedDt: TaskMinionListResponse["finished_dt"];
  minionId: TaskMinionListResponse["minion_id"];
  minionInnerId: TaskMinionListResponse["minion_inner_id"];
  onRestartFailedMinion: MinionTaskRestartFailedButtonProps["onRestartFailedMinion"];
}

export function MinionTaskResultsShortInfo({
  status,
  startLastDt,
  finishedDt,
  minionId,
  minionInnerId,
  onRestartFailedMinion,
}: MinionTaskResultsShortInfoProps) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");

  const items = useMemo<InfoDescriptionsProps["items"]>(
    () => [
      {
        label: tCommon("fields.status"),
        children: (
          <Flex className={styles.status} align="center" gap="small">
            <MinionTaskStatus status={status} showIcon />

            {status === TaskMinionStatus.Failed && (
              <MinionTaskRestartFailedButton
                minionId={minionId}
                minionInnerId={minionInnerId}
                onRestartFailedMinion={onRestartFailedMinion}
              />
            )}
          </Flex>
        ),
      },
      {
        label: t("task.minions.table-started"),
        children: startLastDt ? (
          formatTimeByUserTZ(startLastDt)
        ) : (
          <>{t("task.minions.table-not-started")}</>
        ),
      },
      {
        label: t("task.minions.table-finished"),
        children: finishedDt ? (
          formatTimeByUserTZ(finishedDt)
        ) : (
          <>{t("task.minions.table-not-started")}</>
        ),
      },
    ],
    [finishedDt, minionId, minionInnerId, onRestartFailedMinion, startLastDt, status, t, tCommon]
  );

  return <InfoDescriptions title={t("task.minion.results")} items={items} />;
}
