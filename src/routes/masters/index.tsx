import { ApiOutlined } from "@ant-design/icons";
import type { MasterViewSchema } from "@saltbox/saltbox-core-api-client";
import {
  ErrorZone,
  PageHeader,
  RefreshButton,
  notify,
  runMutation,
} from "@saltbox/saltbox-frontend-common";
import { Button, Empty, Skeleton, Spin } from "antd";
import { observer } from "mobx-react-lite";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { mastersStore } from "saltbox-core/store";

import { MasterCard } from "./-components/master-card";
import { RenameMasterModal } from "./-components/rename-master-modal";
import styles from "./index.module.css";

function MastersPage() {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const { isLoading, isPinging, masters, mastersLoad } = mastersStore;
  const [masterToRename, setMasterToRename] = useState<MasterViewSchema>();

  const handleOpenRenameModal = (master: MasterViewSchema) => {
    setMasterToRename((currentMaster) => currentMaster ?? master);
  };

  const handlePingMasters = () => {
    runMutation({
      run: mastersStore.pingMasters,
      errorMessage: t("masters.error-on-ping-masters"),
    });
  };

  useEffect(() => {
    mastersStore.loadMasters();
    const timer = window.setInterval(() => {
      if (
        !mastersStore.isLoading &&
        !mastersStore.isPinging &&
        !mastersStore.changingMasterIds.size
      ) {
        mastersStore.loadMasters();
      }
    }, 30_000);

    return () => {
      window.clearInterval(timer);
      mastersStore.reset();
    };
  }, []);

  const changeMasterStatus = (
    id: string,
    change: (id: string) => Promise<MasterViewSchema>
  ): Promise<void> => {
    return runMutation({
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
        <Button icon={<ApiOutlined />} loading={isPinging} onClick={handlePingMasters}>
          {t("masters.check-availability")}
        </Button>
        <RefreshButton
          aria-label={tCommon("actions.refresh")}
          loading={isLoading}
          disabled={isLoading}
          onClick={mastersStore.loadMasters}
        />
      </div>

      <ErrorZone level="block" loaders={[mastersLoad]}>
        <Skeleton loading={isLoading && mastersLoad.isInitialLoad} active>
          <Spin spinning={isLoading && mastersLoad.isInitialLoad} wrapperClassName={styles.list}>
            {masters.length > 0 ? (
              <div className={styles.grid}>
                {masters.map((master) => (
                  <MasterCard
                    key={master.id}
                    master={master}
                    onChangeStatus={changeMasterStatus}
                    onRename={handleOpenRenameModal}
                  />
                ))}
              </div>
            ) : !mastersLoad.isInitialLoad ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("masters.empty")} />
            ) : null}
          </Spin>
        </Skeleton>
      </ErrorZone>
      {masterToRename && (
        <RenameMasterModal
          master={masterToRename}
          onAfterClose={() => setMasterToRename(undefined)}
        />
      )}
    </>
  );
}

export default observer(MastersPage);
