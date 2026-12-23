import { createSelectColumn, usePageSelection } from "@saltbox/saltbox-frontend-common";
import {
  functionalUpdate,
  type ColumnDef,
  type OnChangeFn,
  type RowSelectionState,
} from "@tanstack/react-table";
import { Checkbox, Tooltip } from "antd";
import { useLayoutEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";

import type { PolicyRow } from "../helpers/placement";
import { getPolicyBranchSelection } from "../helpers/policy-branch-selection";
import type { searchPolicyTree } from "../helpers/search-policy-tree";
import { PolicyTreeHeader } from "../ui/policy-tree-header";

const getPolicyId = (policy: PolicyRow) => policy.id;

export function usePolicyTreeSelection(
  result: ReturnType<typeof searchPolicyTree> | undefined,
  getLabel: (policy: PolicyRow) => string
) {
  const { t } = useTranslation();
  const { selectable, hasContext } = result ?? {};
  const rows = useMemo(() => (selectable ? Array.from(selectable.values()) : []), [selectable]);
  const { rowSelection, selectedItems, handleRowSelectionChange, clearSelection } =
    usePageSelection(rows, getPolicyId);
  const { checked, partial } = useMemo(
    () => getPolicyBranchSelection(rows, rowSelection),
    [rows, rowSelection]
  );

  // usePageSelection хранит выбор между страницами. В дереве снимаем пропавшие из результата ID.
  useLayoutEffect(() => {
    if (!selectedItems.some(({ id }) => !selectable?.has(id))) return;
    handleRowSelectionChange(
      Object.fromEntries(
        selectedItems.filter(({ id }) => selectable?.has(id)).map(({ id }) => [id, true])
      )
    );
  }, [selectedItems, selectable, handleRowSelectionChange]);

  const column = useMemo<ColumnDef<PolicyRow>>(() => {
    const contextLabel = t("minions.policies.tree-context-only");
    const column = createSelectColumn<PolicyRow>("page");
    column.header = PolicyTreeHeader;
    column.cell = ({ row }) => {
      const label = getLabel(row.original);
      if (!selectable.has(row.id)) {
        return (
          <Tooltip title={contextLabel}>
            <span className="prevent-row-click">
              <Checkbox disabled aria-label={`${label}. ${contextLabel}`} />
            </span>
          </Tooltip>
        );
      }
      const isPartial = partial.has(row.id);
      const hint = isPartial
        ? t(
            rowSelection[row.id]
              ? "minions.policies.tree-partial-included"
              : "minions.policies.tree-partial-excluded"
          )
        : undefined;
      const checkbox = (
        <Checkbox
          className="prevent-row-click"
          aria-label={hint ? `${label}. ${hint}` : label}
          checked={row.getIsSelected()}
          indeterminate={isPartial}
          onChange={row.getToggleSelectedHandler()}
        />
      );
      return row.subRows.length ? (
        <Tooltip title={hint} trigger={["hover", "focus"]}>
          {checkbox}
        </Tooltip>
      ) : (
        checkbox
      );
    };
    return column;
  }, [getLabel, partial, rowSelection, selectable, t]);

  const handleChange: OnChangeFn<RowSelectionState> = (updater) => {
    const next = functionalUpdate(updater, rowSelection);
    // Ctrl/Cmd + клик по строке обходит чекбокс и по умолчанию выбирает всю ветвь.
    if (hasContext && Object.keys(next).some((id) => !selectable.has(id))) return;
    handleRowSelectionChange(next);
  };

  // FastTable переключает ветвь по отметке родителя. Операции применяем к реальным ID.
  return { column, rowSelection: checked, selectedItems, handleChange, clearSelection };
}
