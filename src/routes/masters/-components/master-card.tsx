import {
  CheckOutlined,
  CloseOutlined,
  EditOutlined,
  EllipsisOutlined,
  ExclamationCircleOutlined,
} from "@ant-design/icons";
import type { MasterViewSchema } from "@saltbox/saltbox-core-api-client";
import {
  Dropdown,
  EMPTY_VALUE,
  formatTimeByUserTZ,
  Modal,
  type ActionDropdownItem,
} from "@saltbox/saltbox-frontend-common";
import { Button, Tooltip } from "antd";
import { observer } from "mobx-react-lite";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import {
  buildMasterPagePath,
  MasterAvailabilityCell,
  MasterStatusBadge,
} from "saltbox-core/features/masters";
import { CONFIRM_MODAL_WIDTH } from "saltbox-core/shared/constants/confirm-modal";
import { mastersStore } from "saltbox-core/store";

import styles from "./master-card.module.css";

type MasterCardProps = {
  master: MasterViewSchema;
  onChangeStatus: (id: string, change: (id: string) => Promise<MasterViewSchema>) => Promise<void>;
  onRename: (master: MasterViewSchema) => void;
};

export const MasterCard = observer(function MasterCard({
  master,
  onChangeStatus,
  onRename,
}: MasterCardProps) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const [modalApi, contextHolder] = Modal.useModal();
  const { id, master_id, status } = master;
  const title = master.title || master_id;
  const isAccepted = status === "accepted";
  const isChanging = mastersStore.isMasterChanging(id);
  const pingWarning =
    isAccepted && mastersStore.hasManualPingTimeout(master_id)
      ? t("masters.manual-ping-timeout")
      : undefined;
  const items: ActionDropdownItem[] = [
    {
      key: "rename",
      label: t("masters.rename"),
      icon: <EditOutlined aria-hidden="true" />,
      disabled: isChanging,
      onClick: () => onRename(master),
    },
  ];

  if (status === "new" || status === "rejected") {
    items.push({
      key: "accept",
      label: t("masters.table-accept"),
      icon: <CheckOutlined aria-hidden="true" />,
      disabled: isChanging,
      onClick: () => onChangeStatus(id, mastersStore.acceptMaster),
    });
  }
  if (status === "new" || isAccepted) {
    items.push({
      key: "reject",
      label: t("masters.table-reject"),
      icon: <CloseOutlined aria-hidden="true" />,
      danger: true,
      disabled: isChanging,
      onClick: () => {
        modalApi.confirm({
          icon: null,
          title: t("masters.reject-confirm-title"),
          content: t(
            isAccepted
              ? "masters.reject-confirm-description"
              : "masters.reject-new-confirm-description",
            { name: title }
          ),
          styles: { content: { whiteSpace: "pre-line" } },
          width: CONFIRM_MODAL_WIDTH,
          okText: tCommon("actions.confirm"),
          cancelText: tCommon("actions.cancel"),
          okButtonProps: { danger: true },
          onOk: () => onChangeStatus(id, mastersStore.rejectMaster),
        });
      },
    });
  }

  return (
    <article className={isAccepted ? `${styles.card} ${styles.clickable}` : styles.card}>
      {contextHolder}
      <div className={styles.header}>
        <div className={styles.identity}>
          <h2 className={styles.title}>
            {isAccepted ? (
              <Link className={styles.link} to={buildMasterPagePath(master_id)}>
                {title}
              </Link>
            ) : (
              title
            )}
          </h2>
          {title !== master_id && (
            <div className={styles.masterId}>{t("masters.controller-id", { id: master_id })}</div>
          )}
        </div>
        <div className={styles.actions}>
          <Dropdown
            trigger={["click"]}
            placement="bottomRight"
            menu={{ items }}
            disabled={isChanging}
          >
            <Button
              size="small"
              type="text"
              icon={<EllipsisOutlined />}
              aria-label={t("masters.table-actions")}
              loading={isChanging}
            />
          </Dropdown>
        </div>
      </div>

      <div className={styles.status}>
        <div className={styles.badges}>
          <MasterStatusBadge status={status} />
          <div className={styles.availability}>
            <MasterAvailabilityCell
              isAccepted={isAccepted}
              isPinging={mastersStore.isPinging}
              availability={master.availability}
            />
            {pingWarning && (
              <Tooltip title={pingWarning} trigger={["hover", "focus"]}>
                <Button
                  color="orange"
                  variant="outlined"
                  size="small"
                  className={styles.warningTrigger}
                  icon={<ExclamationCircleOutlined aria-hidden="true" />}
                  aria-label={pingWarning}
                />
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      <dl className={styles.counts}>
        <div>
          <dt>{t("masters.table-never-active-minions-count")}</dt>
          <dd>{master.never_active_minions_count ?? 0}</dd>
        </div>
        <div>
          <dt>{t("masters.table-not-active-minions-count")}</dt>
          <dd>{master.not_active_minions_count ?? 0}</dd>
        </div>
        <div>
          <dt>{t("masters.table-total-minions-count")}</dt>
          <dd>{master.minions_count ?? 0}</dd>
        </div>
      </dl>

      <dl className={styles.dates}>
        <div>
          <dt>{t("masters.availability-checked")}</dt>
          <dd>
            {isAccepted && master.availability_checked_at
              ? formatTimeByUserTZ(master.availability_checked_at)
              : EMPTY_VALUE}
          </dd>
        </div>
        <div>
          <dt>{tCommon("fields.created")}</dt>
          <dd>{formatTimeByUserTZ(master.created)}</dd>
        </div>
        <div>
          <dt>{tCommon("fields.modified")}</dt>
          <dd>{formatTimeByUserTZ(master.modified)}</dd>
        </div>
      </dl>
    </article>
  );
});
