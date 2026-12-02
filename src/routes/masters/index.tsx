import { ApiOutlined } from "@ant-design/icons";
import type { MasterViewSchema } from "@saltbox/saltbox-core-api-client";
import {
  ErrorZone,
  PageHeader,
  RefreshButton,
  notify,
  runMutation,
} from "@saltbox/saltbox-frontend-common";
import { Button, Empty, Select, Skeleton, Spin } from "antd";
import { observer } from "mobx-react-lite";
import { useEffect, useEffectEvent } from "react";
import { useTranslation } from "react-i18next";

import { mastersStore } from "saltbox-core/store";

import { MasterCard } from "./-components/master-card";
import styles from "./index.module.css";

const sortFields = [
  { id: "created", label: "masters.table-created" },
  { id: "modified", label: "masters.table-modified" },
  { id: "master_id", label: "masters.table-master-id" },
  { id: "status", label: "masters.table-status" },
  { id: "never_active_minions_count", label: "masters.table-never-active-minions-count" },
  { id: "not_active_minions_count", label: "masters.table-not-active-minions-count" },
  { id: "minions_count", label: "masters.table-total-minions-count" },
] as const;

const sortOrders = sortFields.flatMap(({ id, label }) => [
  { id, label, desc: true, value: `${id}:desc` },
  { id, label, desc: false, value: `${id}:asc` },
]);

function MastersPage() {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const { isLoading, isManualPinging, isPinging, masters, mastersLoad, sorting } = mastersStore;
  const currentSort = sorting[0];
  const sortValue = currentSort && `${currentSort.id}:${currentSort.desc ? "desc" : "asc"}`;
  const sortOptions = sortOrders.map(({ label, desc, value }) => ({
    value,
    label: t(desc ? "masters.sort-descending" : "masters.sort-ascending", { field: t(label) }),
  }));

  const handlePingMasters = (manual: boolean) => {
    runMutation({
      run: () => mastersStore.pingMasters({ manual }),
      errorMessage: t("masters.error-on-ping-masters"),
    });
  };

  const pingOnMount = useEffectEvent(() => handlePingMasters(false));

  useEffect(() => {
    mastersStore.loadMasters();
    pingOnMount();

    return () => {
      mastersStore.reset();
    };
    // Effect Events are intentionally excluded from dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeMasterStatus = (
    id: string,
    change: (id: string) => Promise<MasterViewSchema>
  ): void => {
    runMutation({
      run: () => change(id),
      errorMessage: t("masters.error-on-change-master-status"),
    }).then((result) => {
      if (!result.ok) return;

      notify.success(
        t("masters.success-on-change-master-status", {
          name: result.data.title,
          status:
            result.data.status === "accepted"
              ? t("masters.table-accepted")
              : t("masters.table-rejected"),
        })
      );
    });
  };

  return (
    <>
      <PageHeader title={t("masters.title")} />

      <div className={`page-actions-buttons ${styles.toolbar}`}>
        <Button
          icon={<ApiOutlined />}
          disabled={isPinging && !isManualPinging}
          loading={isManualPinging}
          onClick={() => handlePingMasters(true)}
        >
          {t("masters.check-availability")}
        </Button>
        <div className={styles.listControls}>
          <Select
            aria-label={t("masters.sort")}
            className={styles.sort}
            options={sortOptions}
            value={sortValue}
            disabled={isLoading}
            onChange={(value) => {
              const order = sortOrders.find((option) => option.value === value);
              if (order) {
                mastersStore.setSorting([{ id: order.id, desc: order.desc }]);
              }
            }}
          />
          <RefreshButton
            aria-label={tCommon("refresh-button.refresh")}
            loading={isLoading}
            disabled={isLoading}
            onClick={mastersStore.loadMasters}
          />
        </div>
      </div>

      <ErrorZone level="block" loaders={[mastersLoad]}>
        <Skeleton loading={isLoading && mastersLoad.isInitialLoad} active>
          <Spin spinning={isLoading} wrapperClassName={styles.list}>
            {masters.length > 0 ? (
              <div className={styles.grid}>
                {masters.map((master) => (
                  <MasterCard key={master.id} master={master} onChangeStatus={changeMasterStatus} />
                ))}
              </div>
            ) : !mastersLoad.isInitialLoad ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("masters.empty")} />
            ) : null}
          </Spin>
        </Skeleton>
      </ErrorZone>
    </>
  );
}

export default observer(MastersPage);
