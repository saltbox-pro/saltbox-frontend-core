import { ReloadOutlined } from "@ant-design/icons";
import {
  EMPTY_VALUE,
  FastTable,
  FastTableRowExpander,
  FastTableTotalBar,
} from "@saltbox/saltbox-frontend-common";
import { createColumnHelper } from "@tanstack/react-table";
import {
  Button,
  Card,
  Collapse,
  Empty,
  Flex,
  Segmented,
  Space,
  Spin,
  Tag,
  Typography,
  type CollapseProps,
} from "antd";
import clsx from "clsx";
import { observer } from "mobx-react-lite";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { CollectionLink } from "saltbox-core/shared/components/collection-link";
import { MinionTaskStatus } from "saltbox-core/shared/components/minion-task-status";
import { INSTANT_COLLAPSE_MOTION } from "saltbox-core/shared/constants/collapse-motion";
import { buildExecutionPagePath, ExecutionKind } from "saltbox-core/shared/execution";

import { buildPolicyTableRows, type MinionPolicyTableRow } from "../helpers/flatten-policy-groups";
import { getPolicyMinionId } from "../helpers/get-policy-minion-id";
import { groupPoliciesByCollectionLevel } from "../helpers/group-policies-by-collection-level";
import { getPolicyTemplateLabel } from "../helpers/policy-title";
import type { MinionPoliciesStore } from "../store/minion-policies-store";

import styles from "./minion-policies-tab.module.css";
import { PolicyConditionTag } from "./policy-condition-tag";

const columnHelper = createColumnHelper<MinionPolicyTableRow>();

type ViewMode = "layers" | "flat";

interface MinionPoliciesGroupsPanelProps {
  store: MinionPoliciesStore;
  minionInnerId: string;
  selectedCollectionId: string | null;
}

export const MinionPoliciesGroupsPanel = observer(function MinionPoliciesGroupsPanel({
  store,
  minionInnerId,
  selectedCollectionId,
}: MinionPoliciesGroupsPanelProps) {
  const { t, i18n } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const [mode, setMode] = useState<ViewMode>("flat");
  const [expandedLevelKeys, setExpandedLevelKeys] = useState<string[]>([]);
  const [levelsSeed, setLevelsSeed] = useState("");
  const [instantCollapseMotion, setInstantCollapseMotion] = useState(false);
  const activeCollectionBlockRef = useRef<HTMLDivElement | null>(null);
  const flatScrollRootRef = useRef<HTMLDivElement | null>(null);

  const flatRows = useMemo(() => buildPolicyTableRows(store.groups), [store.groups]);
  const levels = useMemo(
    () => groupPoliciesByCollectionLevel(store.groups, store.treeNodes),
    [store.groups, store.treeNodes]
  );

  const flatCollectionAnchorId = useMemo(() => {
    if (!selectedCollectionId || mode !== "flat") {
      return null;
    }

    return flatRows.find((row) => row.collectionId === selectedCollectionId)?.id ?? null;
  }, [flatRows, mode, selectedCollectionId]);

  useLayoutEffect(() => {
    const nextLevelsSeed = levels.map((level) => level.level).join(",");
    if (nextLevelsSeed === levelsSeed) {
      return;
    }

    setLevelsSeed(nextLevelsSeed);
    setExpandedLevelKeys(levels.map((level) => String(level.level)));
    setInstantCollapseMotion(true);
  }, [levels, levelsSeed]);

  useEffect(() => {
    if (!instantCollapseMotion) {
      return;
    }

    setInstantCollapseMotion(false);
  }, [instantCollapseMotion]);

  useEffect(() => {
    if (!selectedCollectionId) {
      return;
    }

    if (mode === "layers") {
      const selectedLevel = levels.find((level) =>
        level.blocks.some((block) => block.collectionId === selectedCollectionId)
      );
      if (!selectedLevel) {
        return;
      }

      const levelKey = String(selectedLevel.level);
      setExpandedLevelKeys((prev) => (prev.includes(levelKey) ? prev : [...prev, levelKey]));
    }

    let cancelled = false;
    const frameId = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (cancelled) {
          return;
        }

        if (mode === "layers") {
          activeCollectionBlockRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }

        const anchor = flatScrollRootRef.current?.querySelector(
          `[data-collection-block="${selectedCollectionId}"]`
        );
        anchor?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frameId);
    };
  }, [flatCollectionAnchorId, levels, mode, selectedCollectionId]);

  const titleColumn = useMemo(
    () =>
      columnHelper.accessor(
        (row) =>
          t("task.page-title", {
            templateName: getPolicyTemplateLabel(row.policy, i18n.language) || EMPTY_VALUE,
            taskId: getPolicyMinionId(row.policy),
          }),
        {
          id: "title",
          header: t("minions.policies.table-policy"),
          cell: ({ row, getValue }) => {
            const isCollectionAnchor = row.id === flatCollectionAnchorId;

            return (
              <span
                data-collection-block={isCollectionAnchor ? row.original.collectionId : undefined}
                className={clsx(
                  styles.policyRowTitle,
                  isCollectionAnchor && styles.collectionBlockActive
                )}
                style={
                  row.depth > 0
                    ? {
                        paddingLeft: `calc(var(--policy-tree-root-offset) + ${row.depth - 1} * var(--policy-tree-level-step))`,
                      }
                    : undefined
                }
              >
                {row.depth > 0 && (
                  <span className={styles.policyTreeBranch} aria-hidden>
                    └
                  </span>
                )}
                <FastTableRowExpander row={row} reserveSpace />
                <span title={t("minions.policies.execution-order")}>№{row.original.position}</span>
                <PolicyConditionTag condition={row.original.policy.task.condition ?? null} />
                <Link
                  to={buildExecutionPagePath(
                    ExecutionKind.Policy,
                    getPolicyMinionId(row.original.policy),
                    row.original.collectionSlug
                  )}
                >
                  {getValue()}
                </Link>
              </span>
            );
          },
          meta: { width: "55%", minWidth: 520 },
        }
      ),
    [flatCollectionAnchorId, i18n.language, t]
  );

  const statusColumn = useMemo(
    () =>
      columnHelper.accessor((row) => row.policy.status, {
        id: "status",
        header: tCommon("fields.status"),
        cell: ({ row }) => <MinionTaskStatus status={row.original.policy.status} showIcon />,
        meta: { width: "15%", minWidth: 140 },
      }),
    [tCommon]
  );

  const weightColumn = useMemo(
    () =>
      columnHelper.accessor((row) => row.policy.task.weight, {
        id: "weight",
        header: t("minions.policies.table-weight"),
        cell: ({ getValue }) => getValue() ?? null,
        meta: { width: "8%", minWidth: 64 },
      }),
    [t]
  );

  const collectionColumn = useMemo(
    () =>
      columnHelper.accessor("collectionTitle", {
        header: tCommon("fields.collection-name"),
        cell: ({ row, getValue }) => (
          <CollectionLink slug={row.original.collectionSlug}>{getValue()}</CollectionLink>
        ),
        meta: { width: "20%", minWidth: 140 },
      }),
    [tCommon]
  );

  const layerTitleColumn = useMemo(
    () => ({
      ...titleColumn,
      meta: { minWidth: 520 },
    }),
    [titleColumn]
  );

  const layerStatusColumn = useMemo(
    () => ({
      ...statusColumn,
      meta: { fixedWidth: 168 },
    }),
    [statusColumn]
  );

  const flatColumns = useMemo(
    () => [titleColumn, statusColumn, weightColumn, collectionColumn],
    [collectionColumn, statusColumn, titleColumn, weightColumn]
  );

  const layerColumns = useMemo(
    () => [layerTitleColumn, layerStatusColumn, weightColumn],
    [layerStatusColumn, layerTitleColumn, weightColumn]
  );

  const isEmpty = flatRows.length === 0;
  const isLoading = store.policiesLoad.isLoading;
  const isLayersWaitingTree = mode === "layers" && !isEmpty && store.treeLoad.isLoading;
  const isInitialLoading = (isLoading && isEmpty) || isLayersWaitingTree;
  const isRefreshing = isLoading && !isEmpty;

  const layerCollapseItems = useMemo<CollapseProps["items"]>(
    () =>
      levels.map((level) => ({
        key: String(level.level),
        label: <Tag>{t("minions.policies.level-label", { level: level.level })}</Tag>,
        children: (
          <Space direction="vertical" size="middle" className={styles.layersPanel}>
            {level.blocks.map((block) => {
              const isActive = selectedCollectionId === block.collectionId;

              return (
                <div
                  key={block.collectionId}
                  ref={isActive ? activeCollectionBlockRef : undefined}
                  data-collection-block={block.collectionId}
                  className={clsx(isActive && styles.collectionBlockActive)}
                >
                  <Card
                    type="inner"
                    size="small"
                    title={
                      <CollectionLink slug={block.collectionSlug}>
                        {block.collectionTitle}
                      </CollectionLink>
                    }
                  >
                    <FastTable.Provider>
                      <FastTable.Listed
                        tableId={`core-minion-policies-layer-${block.collectionId}`}
                        columns={layerColumns}
                        data={block.rows}
                        getRowId={(row) => row.id}
                        getSubRows={(row) => row.children}
                        forceExpandAll
                        expandResetKey={isActive ? selectedCollectionId : null}
                        showTreeExpander={false}
                        treeIndentSize={0}
                        enableColumnSettings={false}
                        isRowActive={() => isActive}
                        hideFooter
                        isEmpty={block.rows.length === 0}
                        isLoading={false}
                        wrapHeaders
                        locale={{ empty: t("minions.policies.empty") }}
                      />
                    </FastTable.Provider>
                  </Card>
                </div>
              );
            })}
          </Space>
        ),
      })),
    [layerColumns, levels, selectedCollectionId, t]
  );

  return (
    <div className={styles.mainPanel}>
      <Flex align="center" justify="space-between" gap="small" className={styles.mainPanelHeader}>
        <Typography.Title level={5} className={styles.mainPanelTitle}>
          {t("minions.policies.execution-order")}
        </Typography.Title>
        <Space size="small">
          <Button
            icon={<ReloadOutlined />}
            aria-label={t("minions.policies.refresh")}
            title={t("minions.policies.refresh")}
            onClick={() => store.reload(minionInnerId)}
            loading={isLoading}
          />
          <Segmented<ViewMode>
            value={mode}
            onChange={setMode}
            options={[
              { label: t("minions.policies.view-flat"), value: "flat" },
              { label: t("minions.policies.view-layers"), value: "layers" },
            ]}
          />
        </Space>
      </Flex>

      {isInitialLoading ? (
        <Flex align="center" justify="center" className={styles.layersLoading}>
          <Spin />
        </Flex>
      ) : isEmpty ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("minions.policies.empty")} />
      ) : (
        <Spin spinning={isRefreshing} wrapperClassName={styles.contentSpin}>
          {mode === "flat" ? (
            <div ref={flatScrollRootRef} className={styles.flatScroll}>
              <FastTable.Provider>
                <FastTable.Listed
                  tableId="core-minion-policies"
                  columns={flatColumns}
                  data={flatRows}
                  getRowId={(row) => row.id}
                  getSubRows={(row) => row.children}
                  forceExpandAll
                  expandResetKey={selectedCollectionId}
                  showTreeExpander={false}
                  treeIndentSize={0}
                  enableColumnSettings={false}
                  isRowActive={(row) =>
                    selectedCollectionId != null && row.collectionId === selectedCollectionId
                  }
                  total={store.policiesTotal}
                  isEmpty={isEmpty}
                  isLoading={false}
                  wrapHeaders
                  locale={{ empty: t("minions.policies.empty") }}
                />
              </FastTable.Provider>
            </div>
          ) : (
            <>
              <div className={styles.layersScroll}>
                <Collapse
                  className={styles.levelsCollapse}
                  size="small"
                  activeKey={expandedLevelKeys}
                  onChange={(keys) =>
                    setExpandedLevelKeys(Array.isArray(keys) ? keys.map(String) : [String(keys)])
                  }
                  items={layerCollapseItems}
                  {...(instantCollapseMotion ? { openMotion: INSTANT_COLLAPSE_MOTION } : {})}
                />
              </div>
              <FastTableTotalBar
                className={styles.layersTotal}
                label={tCommon("fast-table.total")}
                total={store.policiesTotal}
              />
            </>
          )}
        </Spin>
      )}
    </div>
  );
});
