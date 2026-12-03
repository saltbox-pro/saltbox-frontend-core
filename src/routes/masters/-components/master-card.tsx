import { EllipsisOutlined, HddOutlined } from "@ant-design/icons";
import type { MasterViewSchema } from "@saltbox/saltbox-core-api-client";
import {
  Dropdown,
  formatTimeByUserTZ,
  type ActionDropdownItem,
} from "@saltbox/saltbox-frontend-common";
import { Button } from "antd";
import { observer } from "mobx-react-lite";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import {
  buildMasterPagePath,
  MasterAvailabilityCell,
  MasterStatusBadge,
} from "saltbox-core/features/masters";
import { mastersStore } from "saltbox-core/store";

import styles from "./master-card.module.css";

type MasterCardProps = {
  master: MasterViewSchema;
  onChangeStatus: (id: string, change: (id: string) => Promise<MasterViewSchema>) => void;
};

export const MasterCard = observer(function MasterCard({
  master,
  onChangeStatus,
}: MasterCardProps) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const { id, master_id, status } = master;
  const isAccepted = status === "accepted";
  const isChanging = mastersStore.isMasterChanging(id);
  const items: ActionDropdownItem[] = [];

  if (status === "new" || status === "rejected") {
    items.push({
      key: "accept",
      label: t("masters.table-accept"),
      disabled: isChanging,
      onClick: () => onChangeStatus(id, mastersStore.acceptMaster),
    });
  }
  if (status === "new" || isAccepted) {
    items.push({
      key: "reject",
      label: t("masters.table-reject"),
      danger: true,
      disabled: isChanging,
      onClick: () => onChangeStatus(id, mastersStore.rejectMaster),
    });
  }

  return (
    <article className={isAccepted ? `${styles.card} ${styles.clickable}` : styles.card}>
      <div className={styles.header}>
        <HddOutlined className={styles.icon} />
        <h2 className={styles.title} title={master_id}>
          {isAccepted ? (
            <Link className={styles.link} to={buildMasterPagePath(master_id)}>
              {master_id}
            </Link>
          ) : (
            master_id
          )}
        </h2>
        <div className={styles.actions}>
          {(items.length > 0 || isChanging) && (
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
                disabled={isChanging}
                loading={isChanging}
              />
            </Dropdown>
          )}
        </div>
      </div>

      <div className={styles.badges}>
        <MasterStatusBadge status={status} />
        <div className={styles.availability}>
          <MasterAvailabilityCell
            isAccepted={isAccepted}
            isPinging={mastersStore.isPinging}
            availability={mastersStore.availabilityByMasterId[master_id]}
          />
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
