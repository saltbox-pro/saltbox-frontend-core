import { SaltKeyMinion, SaltKeyStatusType } from "@saltbox/saltbox-core-api-client";
import {
  type MinionDetailTabPlugin,
  notify,
  resolvePluginLocalizedLabel,
  runMutation,
  useInfoDrawer,
} from "@saltbox/saltbox-frontend-common";
import { RowSelectionState } from "@tanstack/react-table";
import { Flex, Modal, Tabs, Typography } from "antd";
import { observer } from "mobx-react-lite";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams, useSearchParams } from "react-router";
import Parcel from "single-spa-react/parcel";

import { MasterConfigurationTab } from "saltbox-core/features/master-configuration";
import { DRAWER_IDS } from "saltbox-core/shared/constants/drawer-ids";
import { asParcelConfig } from "saltbox-core/shared/utils/as-parcel-config";
import { appStore, SaltKeysStore, type SaltKeyWithId } from "saltbox-core/store";
import {
  MinionDetailsDrawer,
  type MinionDetailsDrawerOpenParams,
} from "saltbox-core/widgets/minion-details-drawer";

import {
  acceptAllSaltKeys,
  deleteAllSaltKeys,
  deleteSaltKeys,
  rejectAllSaltKeys,
  rejectSaltKeys,
} from "./-api/salt-keys-actions";
import { MasterJobsTab } from "./-components/master-jobs-tab";
import { MasterPageHeader } from "./-components/master-page-header";
import { SaltKeyDrawerSection } from "./-components/salt-key-drawer-section";
import { SaltKeysAcceptConflictModal } from "./-components/salt-keys-accept-conflict-modal";
import { SaltKeysAcceptPerKeyModal } from "./-components/salt-keys-accept-per-key-modal";
import { SaltKeysDeleteConfirmModal } from "./-components/salt-keys-delete-confirm-modal";
import { SaltKeysTab } from "./-components/salt-keys-tab";
import { useAcceptSelectedFlow } from "./-components/use-accept-selected-flow";
import styles from "./index.module.css";

function toSaltKeyMinions(
  keys: Array<SaltKeyWithId>,
  masterId: string | undefined
): SaltKeyMinion[] {
  return [
    ...new Map(
      keys.map((k) => [
        k.minion_id,
        { minion_id: k.minion_id, salt_master: masterId } as SaltKeyMinion,
      ])
    ).values(),
  ];
}

const MasterPage = observer(() => {
  const { t, i18n } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const [modalApi, modalContextHolder] = Modal.useModal();

  const { mid: masterId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = useMemo(() => searchParams.get("tab") || "jobs", [searchParams]);
  const [saltKeysStore] = useState(() => new SaltKeysStore());

  const drawer = useInfoDrawer<MinionDetailsDrawerOpenParams, string, HTMLTableSectionElement>({
    getId: (params) => params.drawerId ?? params.minionId,
    drawerId: DRAWER_IDS.minionDetails,
  });

  const [selection, setSelection] = useState<RowSelectionState>({});
  const [isSendingAction, setIsSendingAction] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmTitle, setDeleteConfirmTitle] = useState("");
  const [deleteConfirmDescription, setDeleteConfirmDescription] = useState("");
  const [deleteConfirmAction, setDeleteConfirmAction] = useState<() => Promise<void>>();

  useEffect(() => {
    if (masterId) {
      saltKeysStore.loadSaltKeys(masterId);
    }
  }, [masterId, saltKeysStore]);

  const drawerArg = drawer.openedArg;
  const drawerKey =
    drawer.isOpened && drawerArg && "masterId" in drawerArg
      ? saltKeysStore.findSaltKey(drawer.openedId, drawerArg.masterId, drawerArg.minionId)
      : null;

  useEffect(() => {
    if (!drawer.isOpened) return;

    if (!drawerKey) {
      drawer.close();
      return;
    }

    if (drawerKey._index !== drawer.openedId) {
      drawer.open({
        masterId: drawerKey.salt_master,
        minionId: drawerKey.minion_id,
        drawerId: drawerKey._index,
      });
    }
  }, [drawer, drawerKey]);

  const { handleAcceptKeys, conflictModalProps, perKeyModalProps } = useAcceptSelectedFlow({
    saltKeysStore,
    modalApi,
    setSelection,
    isSendingAction,
    setIsSendingAction,
  });

  const getSelectedKeys = useCallback(
    () => saltKeysStore.allSaltKeys.filter((key) => selection[key._index]),
    [saltKeysStore, selection]
  );

  const handleRejectKeys = useCallback(
    (keys: Array<SaltKeyWithId>) => {
      if (keys.length === 0) return;

      modalApi.confirm({
        title: t("master.reject-selected-confirm-title"),
        content: t("master.reject-selected-confirm-description", {
          count: keys.length,
        }),
        icon: null,
        okText: tCommon("actions.yes"),
        cancelText: tCommon("actions.no"),
        okButtonProps: { loading: isSendingAction },
        onOk: async () => {
          setIsSendingAction(true);
          const result = await runMutation({
            run: () => rejectSaltKeys(toSaltKeyMinions(keys, masterId)),
            errorMessage: t("master.reject-selected-failed"),
          });
          if (result.ok) {
            notify.success(
              t("master.reject-selected-success", { count: result.data?.minions?.length ?? 0 })
            );
          }
          setIsSendingAction(false);
          setSelection({});
          saltKeysStore.refresh();
        },
      });
    },
    [isSendingAction, masterId, modalApi, saltKeysStore, t, tCommon]
  );

  const handleDeleteKeys = useCallback(
    (keys: Array<SaltKeyWithId>, warning?: string) => {
      if (keys.length === 0) return;

      modalApi.confirm({
        title: t("master.delete-selected-confirm-title"),
        content: (
          <Flex vertical gap="small">
            {t("master.delete-selected-confirm-description", {
              count: keys.length,
              master: masterId,
            })}
            {warning && <Typography.Text type="danger">{warning}</Typography.Text>}
          </Flex>
        ),
        icon: null,
        okText: tCommon("actions.delete"),
        cancelText: tCommon("actions.cancel"),
        okButtonProps: { danger: true, loading: isSendingAction },
        onOk: async () => {
          setIsSendingAction(true);
          const minions = toSaltKeyMinions(keys, masterId);
          const result = await runMutation({
            run: () => deleteSaltKeys(minions),
            errorMessage: t("master.delete-selected-failed"),
          });
          if (result.ok) {
            notify.success(t("master.delete-selected-success", { count: minions.length }));
          }
          setIsSendingAction(false);
          setSelection({});
          saltKeysStore.refresh();
        },
      });
    },
    [isSendingAction, masterId, modalApi, saltKeysStore, t, tCommon]
  );

  const handleDeleteDrawerKey = useCallback(
    (saltKey: SaltKeyWithId) => {
      const warning =
        saltKey.status !== SaltKeyStatusType.Accepted && saltKeysStore.hasAcceptedKey(saltKey)
          ? t("master.delete-key-accepted-warning", { minionId: saltKey.minion_id })
          : undefined;
      handleDeleteKeys([saltKey], warning);
    },
    [handleDeleteKeys, saltKeysStore, t]
  );

  const handleAcceptAll = useCallback(() => {
    if (Object.keys(selection).length !== 0) return;

    modalApi.confirm({
      title: t("master.accept-all-confirm-title"),
      content: t("master.accept-all-confirm-description", { count: saltKeysStore.unacceptedCount }),
      icon: null,
      okText: tCommon("actions.yes"),
      cancelText: tCommon("actions.no"),
      okButtonProps: { loading: isSendingAction },
      onOk: async () => {
        setIsSendingAction(true);
        const result = await runMutation({
          run: () => acceptAllSaltKeys(masterId!),
          errorMessage: t("master.accept-all-failed"),
        });
        if (result.ok) {
          notify.success(
            t("master.accept-all-success", { count: result.data?.minions?.length ?? 0 })
          );
        }
        setIsSendingAction(false);
        setSelection({});
        saltKeysStore.refresh();
      },
    });
  }, [isSendingAction, masterId, modalApi, saltKeysStore, selection, t, tCommon]);

  const handleRejectAll = useCallback(() => {
    if (Object.keys(selection).length !== 0) return;

    modalApi.confirm({
      title: t("master.reject-all-confirm-title"),
      content: t("master.reject-all-confirm-description", { count: saltKeysStore.unacceptedCount }),
      icon: null,
      okText: tCommon("actions.yes"),
      cancelText: tCommon("actions.no"),
      okButtonProps: { loading: isSendingAction },
      onOk: async () => {
        setIsSendingAction(true);
        const result = await runMutation({
          run: () => rejectAllSaltKeys(masterId!),
          errorMessage: t("master.reject-all-failed"),
        });
        if (result.ok) {
          notify.success(
            t("master.reject-all-success", { count: result.data?.minions?.length ?? 0 })
          );
        }
        setIsSendingAction(false);
        setSelection({});
        saltKeysStore.refresh();
      },
    });
  }, [isSendingAction, masterId, modalApi, saltKeysStore, selection, t, tCommon]);

  const handleDeleteAll = useCallback(() => {
    if (Object.keys(selection).length !== 0) return;

    setDeleteConfirmTitle(t("master.delete-all-confirm-title"));
    setDeleteConfirmDescription(t("master.delete-all-confirm-description", { master: masterId }));
    setDeleteConfirmAction(() => async () => {
      setIsSendingAction(true);
      const totalBeforeDelete = saltKeysStore.total;
      const result = await runMutation({
        run: () => deleteAllSaltKeys(masterId!),
        errorMessage: t("master.delete-all-failed"),
      });
      if (result.ok) {
        notify.success(t("master.delete-all-success", { count: totalBeforeDelete }));
      }
      setIsSendingAction(false);
      setSelection({});
      saltKeysStore.refresh();
    });
    setDeleteConfirmOpen(true);
  }, [masterId, saltKeysStore, selection, t]);

  const handleSaltKeyRowClick = useCallback(
    (saltKey: SaltKeyWithId) => {
      drawer.toggle({
        masterId: saltKey.salt_master ?? masterId ?? "",
        minionId: saltKey.minion_id,
        drawerId: saltKey._index,
      });
    },
    [drawer, masterId]
  );

  const handleTabChange = useCallback(
    (tabKey: string) => {
      setSearchParams((prev) => {
        const newParams = new URLSearchParams(prev);
        newParams.set("tab", tabKey);
        return newParams;
      });
    },
    [setSearchParams]
  );

  const tabItems = useMemo(
    () => [
      {
        key: "jobs",
        label: t("master.tab-jobs-title"),
        className: styles.flexTab,
        children: masterId ? <MasterJobsTab key={masterId} masterId={masterId} /> : null,
      },
      {
        key: "salt-keys",
        label: t("master.tab-salt-keys-title"),
        className: styles.flexTab,
        children: (
          <SaltKeysTab
            store={saltKeysStore}
            drawer={drawer}
            selection={selection}
            onSelectionChange={setSelection}
            isSendingAction={isSendingAction}
            onRowClick={handleSaltKeyRowClick}
            onAcceptSelected={() => handleAcceptKeys(getSelectedKeys())}
            onRejectSelected={() => handleRejectKeys(getSelectedKeys())}
            onDeleteSelected={() => handleDeleteKeys(getSelectedKeys())}
            onAcceptAll={handleAcceptAll}
            onRejectAll={handleRejectAll}
            onDeleteAll={handleDeleteAll}
          />
        ),
      },
    ],
    [
      drawer,
      saltKeysStore,
      isSendingAction,
      selection,
      getSelectedKeys,
      handleSaltKeyRowClick,
      handleAcceptKeys,
      handleRejectKeys,
      handleDeleteKeys,
      handleAcceptAll,
      handleRejectAll,
      handleDeleteAll,
      masterId,
      t,
    ]
  );

  const plugins = appStore.pluginsStore?.plugins as
    | Record<string, MinionDetailTabPlugin[]>
    | undefined;
  const language = (i18n.resolvedLanguage ?? i18n.language).split("-")[0];
  const controllerTabs = masterId
    ? (plugins?.["master.detail.tabs"] ?? []).map((plugin) => ({
        key: plugin.key,
        label: resolvePluginLocalizedLabel(plugin.label ?? plugin.key, language, plugin.key),
        className: styles.flexTab,
        children: <Parcel config={asParcelConfig(plugin.parcel)} customProps={{ masterId }} />,
      }))
    : [];

  return (
    <>
      {modalContextHolder}

      <MasterPageHeader masterId={masterId} />

      <Tabs
        activeKey={activeTab}
        onChange={handleTabChange}
        items={[
          ...tabItems,
          ...controllerTabs,
          {
            key: "configuration",
            label: t("configuration.title"),
            className: styles.flexTab,
            children: masterId && (
              <MasterConfigurationTab
                key={masterId}
                masterId={masterId}
                active={activeTab === "configuration"}
              />
            ),
          },
        ]}
        className={styles.masterTabs}
      />

      <MinionDetailsDrawer
        drawer={drawer}
        allowMissingMinion
        topContent={
          drawerKey && (
            <SaltKeyDrawerSection
              saltKey={drawerKey}
              disabled={isSendingAction || saltKeysStore.isLoading}
              onAccept={() => handleAcceptKeys([drawerKey])}
              onReject={() => handleRejectKeys([drawerKey])}
              onDelete={() => handleDeleteDrawerKey(drawerKey)}
            />
          )
        }
      />

      <SaltKeysAcceptConflictModal {...conflictModalProps} />

      <SaltKeysAcceptPerKeyModal {...perKeyModalProps} />

      <SaltKeysDeleteConfirmModal
        open={deleteConfirmOpen}
        title={deleteConfirmTitle}
        description={deleteConfirmDescription}
        isSending={isSendingAction}
        onConfirm={() => {
          deleteConfirmAction?.().finally(() => setDeleteConfirmOpen(false));
        }}
        onClose={() => setDeleteConfirmOpen(false)}
      />
    </>
  );
});

export default MasterPage;
