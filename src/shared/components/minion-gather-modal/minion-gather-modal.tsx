import { GatheredMinionSchema, MinionsGatherTgtTypeEnum } from "@saltbox/saltbox-core-api-client";
import {
  CopyToClipboardButton,
  createLoader,
  ErrorZone,
  Modal,
} from "@saltbox/saltbox-frontend-common";
import { Button, List, Spin, Typography } from "antd";
import { observer } from "mobx-react-lite";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { apiCoreStore } from "saltbox-core/store";

import styles from "./minion-gather-modal.module.css";

interface MinionGatherModalProps {
  isOpen: boolean;
  onClose: () => void;
  target: string;
  targetType: MinionsGatherTgtTypeEnum;
  master: string;
}

export const MinionGatherModal = observer(function MinionGatherModal({
  isOpen,
  onClose,
  target,
  targetType,
  master,
}: MinionGatherModalProps) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const [minions, setMinions] = useState<GatheredMinionSchema[]>([]);
  const [count, setCount] = useState<number>(0);

  const [minionsLoad] = useState(() =>
    createLoader({
      run: (tgt: string, tgtType: MinionsGatherTgtTypeEnum, master: string) =>
        apiCoreStore.minionsApi?.minionsGather({
          tgt,
          tgt_type: tgtType,
          master,
        }),
      onSuccess: (response) => {
        setMinions(response?.minions ?? []);
        setCount(response?.count ?? 0);
      },
    })
  );
  const totalMinionsText =
    count >= 100
      ? t("minion-gather-modal.first-100-minions")
      : t("minion-gather-modal.total-minions", { count });

  useEffect(() => {
    if (isOpen && target && targetType && master) {
      minionsLoad.run(target, targetType, master).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, target, targetType, master]);

  return (
    <Modal
      title={t("minion-gather-modal.title")}
      open={isOpen}
      onCancel={onClose}
      footer={[
        <Button key="close" onClick={onClose}>
          {tCommon("actions.close")}
        </Button>,
      ]}
    >
      <Spin spinning={minionsLoad.isLoading}>
        <ErrorZone level="block" loaders={[minionsLoad]}>
          <Typography.Text strong>{totalMinionsText}</Typography.Text>
          <List
            dataSource={minions}
            renderItem={(item) => (
              <List.Item className={styles.listRow}>
                <span className={styles.rowContent}>
                  <span className={styles.minionId}>{item.minion_id}</span>
                  <span className={styles.rowActions}>
                    <CopyToClipboardButton text={item.minion_id} />
                  </span>
                </span>
              </List.Item>
            )}
          />
        </ErrorZone>
      </Spin>
    </Modal>
  );
});
