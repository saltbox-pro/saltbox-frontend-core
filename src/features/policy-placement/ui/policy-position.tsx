import { BranchesOutlined, FolderOpenOutlined } from "@ant-design/icons";
import { FastTable } from "@saltbox/saltbox-frontend-common";
import { createColumnHelper } from "@tanstack/react-table";
import { Alert, Button, Flex, Typography } from "antd";
import { observer } from "mobx-react-lite";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { PolicyConditionTag } from "saltbox-core/shared/components/task/policy-condition-tag";
import { ExecutionStatus, getPolicyMigration } from "saltbox-core/shared/execution";

import {
  movePolicy,
  insertionIndex,
  parseWeight,
  weightOf,
  type PlacementDraft,
} from "../helpers/placement";
import { policyLabel, resolvePolicyTitle } from "../helpers/policy-label";
import {
  buildPositionRows,
  DRAFT_ROW_ID,
  PREVIEW_SIZE,
  type PositionRow,
} from "../helpers/position-rows";
import type { PolicyPlacementStore } from "../store/policy-placement-store";

import styles from "./policy-position.module.css";

const columnHelper = createColumnHelper<PositionRow>();

// Колонка веса вмещает отступы ячейки и по ширине цифры табличного шрифта на каждый знак.
const WEIGHT_CELL_PADDING_PX = 24;
const WEIGHT_CHAR_WIDTH_PX = 8;
const MIN_WEIGHT_WIDTH_PX = 88;

type Props = {
  store: PolicyPlacementStore;
  collectionName: string;
  existingId?: string;
  currentTitle?: string;
  full?: boolean;
} & (
  | { draft: PlacementDraft; currentTitle: string; createdId?: never }
  | { existingId: string; createdId?: never; draft?: never }
  | { createdId: string; existingId?: never; draft?: never }
);

export const PolicyPosition = observer(function PolicyPosition({
  store,
  collectionName,
  draft,
  createdId: savedId,
  existingId,
  currentTitle,
  full,
}: Props) {
  const { t, i18n } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const [showAll, setShowAll] = useState(false);
  // До закрытия обзора показываем снимок без уже записанной политики.
  const createdId = existingId ?? savedId;
  const source = createdId ? store.tree : (store.saved?.preview ?? store.tree);
  const { parent_id, condition, weight: rawWeight } = draft ?? {};
  const tree = useMemo(
    () =>
      existingId && source && rawWeight !== undefined
        ? movePolicy(source, existingId, { parent_id, condition, weight: rawWeight })
        : source,
    [source, existingId, parent_id, condition, rawWeight]
  );
  const parentId = (createdId ? tree?.byId.get(createdId)?.parent_id : draft?.parent_id) ?? "";
  const weight = draft && parseWeight(draft.weight);
  const parent = tree?.byId.get(parentId);
  const siblings = tree?.groups.get(parentId) ?? [];
  const index = createdId
    ? siblings.findIndex((item) => item.id === createdId)
    : weight === undefined
      ? -1
      : insertionIndex(siblings, weight);

  const total = siblings.length + (createdId ? 0 : 1);
  const canExpand = !savedId && !full && total > PREVIEW_SIZE;
  const firstPosition = tree?.firstPosition.get(parentId);
  if (firstPosition === undefined || index < 0) return null;

  const isDetails = !!existingId && !draft;
  const context = parent
    ? policyLabel(parent.id, resolvePolicyTitle(parent.task_template, i18n.language))
    : isDetails
      ? `${collectionName} · ${t("policy-placement.root")}`
      : collectionName;
  const children = buildPositionRows({
    siblings,
    index,
    firstPosition,
    withDraft: !createdId,
    compact: canExpand && !showAll,
  });
  const currentId = createdId ?? DRAFT_ROW_ID;
  const weightWidth = children.reduce((width, row) => {
    if (row.hidden) return width;
    const value = row.policy ? weightOf(row.policy) : weight;
    return Math.max(width, WEIGHT_CELL_PADDING_PX + String(value).length * WEIGHT_CHAR_WIDTH_PX);
  }, MIN_WEIGHT_WIDTH_PX);
  const columns = [
    columnHelper.display({
      id: "policy",
      header: t("minions.policies.table-policy"),
      meta: { ellipsis: false },
      cell: ({ row }) => {
        if (row.depth === 0) {
          return (
            <span className={styles.context}>
              {parent ? (
                <BranchesOutlined aria-label={t("policy-placement.parent")} />
              ) : (
                <FolderOpenOutlined aria-label={tCommon("fields.collection-name")} />
              )}
              <span className={styles.contextName} title={context}>
                {context}
              </span>
            </span>
          );
        }
        const { policy, hidden, position } = row.original;
        if (hidden) {
          return (
            <Typography.Text type="secondary">
              {hidden.direction} {t("policy-placement.more", { count: hidden.count })}
            </Typography.Text>
          );
        }
        const current = row.id === currentId;
        const label =
          current && currentTitle
            ? currentTitle
            : resolvePolicyTitle(policy?.task_template, i18n.language);
        return (
          <span className={styles.title}>
            <span className={styles.number} title={t("policy-placement.collection-position")}>
              №{position}
            </span>
            <PolicyConditionTag
              condition={(policy ? policy.condition : draft?.condition) ?? null}
            />
            <span>
              {label}
              {policy && (
                <span className={label && !current ? styles.secondary : undefined}>
                  {label && " · "}
                  {policy.id}
                </span>
              )}
            </span>
          </span>
        );
      },
    }),
    columnHelper.display({
      id: "weight",
      header: t("minions.policies.table-weight"),
      meta: { fixedWidth: weightWidth, tdClassName: styles.weight, ellipsis: false },
      cell: ({ row }) => {
        if (row.depth === 0 || row.original.hidden) return <span />;
        return row.original.policy ? weightOf(row.original.policy) : weight;
      },
    }),
  ];

  return (
    <Flex vertical gap="1em">
      {parent?.status?.type === ExecutionStatus.Stopped && (
        <Alert type="warning" showIcon message={t("policy-placement.stopped")} />
      )}
      {getPolicyMigration(parent?.status?.data)?.blocked && (
        <Alert type="warning" showIcon message={t("policy-placement.conflict")} />
      )}
      <Flex align="center" justify="space-between" wrap="wrap">
        <Typography.Text strong className={styles.sectionTitle}>
          {t("policy-placement.position")}
        </Typography.Text>
        {canExpand && (
          <Button
            type="link"
            size="small"
            aria-expanded={showAll}
            onClick={() => setShowAll(!showAll)}
          >
            {showAll ? t("policy-placement.nearest") : t("policy-placement.show-all", { total })}
          </Button>
        )}
      </Flex>
      <div className={styles.viewport} data-expandable={canExpand || undefined}>
        <FastTable.Provider>
          <FastTable.Listed<PositionRow>
            tableId="policy-position"
            tableAria={{ "aria-label": t("policy-placement.position"), "aria-live": "polite" }}
            columns={columns}
            data={[{ id: "context", children }]}
            getRowId={(row) => row.id}
            getSubRows={(row) => row.children}
            getRowCanExpand={() => false}
            forceExpandAll
            showTreeLines
            activeRowId={currentId}
            useVirtualScroll
            keepFirstRowMounted
            centerActiveRow
            estimatedRowHeight={41}
            estimatedExpandedRowHeight={41}
            enableColumnSettings={false}
            hideFooter
          />
        </FastTable.Provider>
      </div>
    </Flex>
  );
});
