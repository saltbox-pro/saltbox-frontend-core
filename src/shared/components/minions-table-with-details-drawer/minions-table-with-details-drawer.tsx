import { ExportOutlined } from "@ant-design/icons";
import { type MinionShortSchema } from "@saltbox/saltbox-core-api-client";
import {
  applyFilterByValue,
  BooleanDisplay,
  canApplyFilterByValue,
  FastTable,
  FilterActionButton,
  createSelectColumn,
  formatTimeByUserTZ,
  getFilterFieldOptions,
  hasFilterByValue,
  useInfoDrawer,
  type CellAction,
  type FilterFieldOptions,
} from "@saltbox/saltbox-frontend-common";
import { createColumnHelper, type OnChangeFn, type RowSelectionState } from "@tanstack/react-table";
import { message } from "antd";
import { observer } from "mobx-react-lite";
import { type ReactNode, useCallback, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";

import { buildMinionDetailsPagePath } from "saltbox-core/features/minion-details";
import { MinionLastActivityCell } from "saltbox-core/shared/components/minion-last-activity";
import { DRAWER_IDS } from "saltbox-core/shared/constants/drawer-ids";
import { getCollectionPath } from "saltbox-core/shared/helpers/collection-route";
import {
  getMinionActivityStatus,
  isMinionNeverActive,
} from "saltbox-core/shared/helpers/minion-activity";
import type { MinionFilterStore, MinionsStore } from "saltbox-core/store";
import { type MinionDetailsDrawerOpenParams } from "saltbox-core/widgets/minion-details-drawer";

import { MinionDetailsDrawerWithFilter } from "./minion-details-drawer-with-filter";
import styles from "./minions-table-with-details-drawer.module.css";

const MinionsTable = FastTable.Paginated<MinionShortSchema>;
const minionsColumnHelper = createColumnHelper<MinionShortSchema>();

const MINIONS_TABLE_DEFAULT_HIDDEN_COLUMN_IDS = [
  "grains.domain",
  "master",
  "grains.saltversion",
  "grains.efi-secure-boot",
  "created",
];

const getMinionRowClassName = (minion: MinionShortSchema) =>
  isMinionNeverActive(minion) ? styles.neverActiveRow : undefined;

export type MinionsTableWithDetailsDrawerProps = {
  slug: string;
  linkedMinionId?: string;
  minionsStore: MinionsStore;
  rowSelection?: RowSelectionState;
  onRowSelectionChange?: OnChangeFn<RowSelectionState>;

  filterStore: MinionFilterStore;
  canFilterByValue?: boolean;
  onAddFilter?: () => void;
  onFiltersApplied?: () => void;
  onRefresh: () => void;
  toolbar: ReactNode;
};

export const MinionsTableWithDetailsDrawer = observer(function MinionsTableWithDetailsDrawer({
  slug,
  linkedMinionId,
  minionsStore,
  rowSelection,
  onRowSelectionChange,
  filterStore,
  canFilterByValue = true,
  onAddFilter,
  onFiltersApplied,
  onRefresh,
  toolbar,
}: MinionsTableWithDetailsDrawerProps) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const navigate = useNavigate();
  const drawer = useInfoDrawer<MinionDetailsDrawerOpenParams, string, HTMLTableSectionElement>({
    getId: (params) => params.drawerId ?? params.minionId,
    drawerId: DRAWER_IDS.minionDetails,
    onClose: () => {
      if (
        linkedMinionId &&
        window.location.pathname.replace(/\/$/, "") ===
          buildMinionDetailsPagePath(slug, linkedMinionId)
      ) {
        navigate(getCollectionPath(slug), { replace: true });
      }
    },
  });
  const { open, close, toggle } = drawer;
  const wasLinked = useRef(false);
  useEffect(() => {
    if (linkedMinionId) {
      open({
        slug,
        innerId: linkedMinionId,
        drawerId: linkedMinionId,
        minionId: "",
        fromLink: true,
      });
    } else if (wasLinked.current) {
      close();
    }
    wasLinked.current = Boolean(linkedMinionId);
  }, [linkedMinionId, slug, open, close]);

  const enableRowSelection = rowSelection !== undefined && onRowSelectionChange !== undefined;
  const isDrawerOpenedRef = useRef(drawer.isOpened);
  isDrawerOpenedRef.current = drawer.isOpened;

  const { filterSchema } = filterStore;

  const getFieldOptions = useMemo(() => {
    const fieldOptionsCache = new Map<string, FilterFieldOptions>();

    return (field: string) => {
      const cached = fieldOptionsCache.get(field);
      if (cached) {
        return cached;
      }

      const options = getFilterFieldOptions(filterSchema, field);
      fieldOptionsCache.set(field, options);
      return options;
    };
  }, [filterSchema]);

  const applyFilter = useCallback(
    (fieldName: string, value: unknown) => {
      if (!canFilterByValue) return;

      const next = applyFilterByValue(filterStore, fieldName, value, {
        search: true,
        fieldOptions: getFieldOptions(fieldName),
      });
      if (!next.ok) {
        message.warning(t("minions.filter-value-unsupported"));
        return;
      }

      onFiltersApplied?.();
      if (next.result === "added") {
        onAddFilter?.();
        if (isDrawerOpenedRef.current) {
          close();
        }
      }
    },
    [canFilterByValue, close, filterStore, getFieldOptions, onAddFilter, onFiltersApplied, t]
  );

  const createFilterAction = useCallback(
    (fieldName: string): CellAction<MinionShortSchema> => {
      const fieldOptions = getFieldOptions(fieldName);

      return {
        icon: FilterActionButton.getIcon(),
        visible: (value) =>
          canFilterByValue && canApplyFilterByValue(filterStore, fieldName, value, fieldOptions),
        getPresentation: (value) =>
          FilterActionButton.getPresentation(
            hasFilterByValue(filterStore, fieldName, value, fieldOptions)
          ),
        onClick: (value) => applyFilter(fieldName, value),
      };
    },
    [applyFilter, canFilterByValue, filterStore, getFieldOptions]
  );

  const columns = useMemo(
    () => [
      ...(enableRowSelection ? [createSelectColumn<MinionShortSchema>("page")] : []),
      minionsColumnHelper.accessor("minion_id", {
        header: tCommon("fields.minion-id"),
        cell: (data) => data.row.original.minion_id ?? data.getValue(),
        meta: {
          showCopy: true,
          copyValue: (row) => row.minion_id ?? row.id,
          actions: [
            {
              icon: <ExportOutlined />,
              getHref: (_, row) => buildMinionDetailsPagePath(slug, row.id),
              title: t("minions.open-minion-details-page"),
            },
          ],
          color: "accent",
          width: "20%",
          minWidth: 260,
        },
      }),
      minionsColumnHelper.accessor("grains.fqdn", {
        id: "grains.fqdn",
        header: t("minions.table-fqdn"),
        meta: {
          width: "18%",
          minWidth: 120,
          actions: [createFilterAction("grains.fqdn")],
        },
      }),
      minionsColumnHelper.accessor("grains.domain", {
        id: "grains.domain",
        header: t("minions.table-domain"),
        meta: {
          width: "5%",
          minWidth: 120,
          actions: [createFilterAction("grains.domain")],
        },
      }),
      minionsColumnHelper.accessor("master", {
        header: tCommon("fields.master"),
        meta: {
          width: "10%",
          minWidth: 150,
          actions: [createFilterAction("master")],
        },
      }),
      minionsColumnHelper.accessor("grains.saltversion", {
        id: "grains.saltversion",
        header: t("minions.table-client-version"),
        meta: {
          width: "5%",
          actions: [createFilterAction("grains.saltversion")],
        },
      }),
      minionsColumnHelper.accessor("grains.osfinger", {
        id: "grains.osfinger",
        header: t("minions.table-os"),
        meta: {
          width: "10%",
          minWidth: 150,
          actions: [createFilterAction("grains.osfinger")],
        },
      }),
      minionsColumnHelper.accessor("grains.efi", {
        id: "grains.efi",
        header: t("minions.table-efi"),
        cell: (data) => {
          const value = data.getValue();
          if (typeof value !== "boolean") return null;
          return t(value ? "minions.boot-mode-uefi" : "minions.boot-mode-legacy");
        },
        meta: {
          width: "2%",
          minWidth: 110,
          ellipsis: false,
          actions: [createFilterAction("grains.efi")],
        },
      }),
      minionsColumnHelper.accessor((row) => row.grains?.efi_secure_boot, {
        id: "grains.efi-secure-boot",
        header: t("minions.table-secure-boot"),
        cell: (data) => {
          const value = data.getValue();
          return typeof value === "boolean" ? <BooleanDisplay value={value} /> : null;
        },
        meta: {
          width: "6%",
          minWidth: 110,
          ellipsis: false,
          actions: [createFilterAction("grains.efi_secure_boot")],
        },
      }),
      minionsColumnHelper.accessor("created", {
        header: tCommon("fields.created"),
        cell: (data) => formatTimeByUserTZ(data.getValue()),
        meta: { width: "11%", minWidth: 170 },
      }),
      minionsColumnHelper.accessor("last_activity", {
        header: t("minions.table-last-activity"),
        cell: (data) => {
          return (
            <MinionLastActivityCell
              date={data.getValue()}
              status={getMinionActivityStatus(data.row.original)}
              fallback={<>{t("minions.never-synced")}</>}
            />
          );
        },
        meta: { width: "10%" },
      }),
    ],
    [createFilterAction, enableRowSelection, slug, t, tCommon]
  );

  const handleRowClick = useCallback(
    (minion: MinionShortSchema) => {
      if (linkedMinionId && linkedMinionId !== minion.id) {
        navigate(buildMinionDetailsPagePath(slug, minion.id), { replace: true });
        return;
      }
      toggle({
        slug,
        minionId: minion.minion_id ?? minion.id,
        drawerId: minion.id,
        innerId: minion.id,
      });
    },
    [toggle, linkedMinionId, navigate, slug]
  );

  return (
    <>
      <FastTable.Provider>
        {toolbar}

        <MinionsTable
          tableId="core-minions"
          columns={columns}
          getRowId={(row) => row.id}
          getRowClassName={getMinionRowClassName}
          data={minionsStore.minions}
          total={minionsStore.totalMinions}
          isLoading={minionsStore.isLoading}
          onRefresh={onRefresh}
          loader={minionsStore.minionsLoad}
          pagination={minionsStore.pagination}
          sorting={minionsStore.sorting}
          scrollResetKey={minionsStore.mongoDBQuery}
          onRowSelectionChange={onRowSelectionChange}
          rowSelection={rowSelection}
          onLazyLoad={(pagination, sorting) => minionsStore.handleLazyLoad(pagination, sorting)}
          activeRowId={drawer.activeRowId}
          bodyRef={drawer.mainContentRef}
          onRowClick={handleRowClick}
          useVirtualScroll
          actionLinkComponent={Link}
          defaultHiddenColumnIds={MINIONS_TABLE_DEFAULT_HIDDEN_COLUMN_IDS}
        />
      </FastTable.Provider>

      <MinionDetailsDrawerWithFilter
        drawer={drawer}
        filterStore={filterStore}
        canFilterByValue={canFilterByValue}
        applyFilter={applyFilter}
        getFieldOptions={getFieldOptions}
      />
    </>
  );
});
