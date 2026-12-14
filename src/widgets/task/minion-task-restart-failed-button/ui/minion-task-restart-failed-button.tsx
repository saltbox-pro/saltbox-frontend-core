import { IssuesCloseOutlined } from "@ant-design/icons";
import { Button } from "antd";
import { useTranslation } from "react-i18next";

import type { ExecutionMinionRow } from "saltbox-core/shared/execution";

import { useRestartFailedMinionHandler } from "../hooks/useRestartFailedMinionHandler";

export interface MinionTaskRestartFailedButtonProps {
  minionId: ExecutionMinionRow["minion_id"];
  minionInnerId: ExecutionMinionRow["minion_inner_id"];
  onRestartFailedMinion?: (minionInnerId: string) => Promise<void>;
}

export function MinionTaskRestartFailedButton({
  minionId,
  minionInnerId,
  onRestartFailedMinion,
}: MinionTaskRestartFailedButtonProps) {
  const { t } = useTranslation();

  const handleRestartFailedMinionClick = useRestartFailedMinionHandler(onRestartFailedMinion, t);

  if (!onRestartFailedMinion || !minionInnerId) {
    return null;
  }

  return (
    <Button
      size="small"
      color="orange"
      variant="solid"
      icon={<IssuesCloseOutlined />}
      title={t("task.restart-failed-minion")}
      onClick={() => handleRestartFailedMinionClick(minionInnerId, minionId)}
    />
  );
}
