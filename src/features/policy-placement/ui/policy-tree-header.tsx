import type { HeaderContext } from "@tanstack/react-table";
import { Checkbox } from "antd";
import { createContext, useContext, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import type { PolicyRow, PolicyTree } from "../helpers/placement";

type HeaderState = {
  selectable?: PolicyTree["byId"];
  selectedCount: number;
  searchGroups?: PolicyTree["groups"];
};

// Стабильный компонент заголовка сохраняет фокус при изменении выбора.
export const PolicyTreeHeaderContext = createContext<HeaderState>({ selectedCount: 0 });

export function PolicyTreeHeader({ table }: HeaderContext<PolicyRow, unknown>) {
  const { t } = useTranslation();
  const { selectable, selectedCount, searchGroups } = useContext(PolicyTreeHeaderContext);
  const total = selectable?.size ?? 0;
  const previousGroups = useRef(searchGroups);

  // После первого сворачивания TanStack хранит явные ID раскрытых ветвей.
  // Раскрываем новых родителей, оставляя прежние ветви в том состоянии, которое задал пользователь.
  useLayoutEffect(() => {
    const previous = previousGroups.current;
    previousGroups.current = searchGroups;
    const expanded = table.getState().expanded;
    if (!previous || !searchGroups || expanded === true) return;

    const added = Array.from(searchGroups.keys()).filter((id) => id && !previous.has(id));
    if (added.length) {
      table.setExpanded({ ...expanded, ...Object.fromEntries(added.map((id) => [id, true])) });
    }
  }, [searchGroups, table]);

  return (
    <Checkbox
      className="prevent-row-click"
      aria-label={t(
        searchGroups ? "minions.policies.tree-select-results" : "minions.policies.tree-select-all"
      )}
      disabled={!total}
      checked={total > 0 && selectedCount === total}
      indeterminate={selectedCount > 0 && selectedCount < total}
      onChange={({ target }) =>
        table.setRowSelection(
          target.checked && selectable
            ? Object.fromEntries(Array.from(selectable.keys(), (id) => [id, true]))
            : {}
        )
      }
    />
  );
}
