import { UniqueValueSchema } from "@saltbox/saltbox-core-api-client";
import {
  applyFilterByValue,
  canApplyFilterByValue,
  FastTable,
  FilterActionButton,
  hasFilterByValue,
} from "@saltbox/saltbox-frontend-common";
import { SortingState, createColumnHelper } from "@tanstack/react-table";
import { observer } from "mobx-react-lite";
import { CSSProperties, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { MinionFilterStore } from "saltbox-core/store";

import { formatPercent } from "../../helpers/format-percent";
import { getChartTotal } from "../../helpers/get-chart-total";
import { valueToText } from "../../model/dashboard-chart-data";

import styles from "./grain-table.module.css";

const columnHelper = createColumnHelper<UniqueValueSchema>();

type GrainTableProps = {
  values: UniqueValueSchema[];
  fieldSource: string;
  filterStore: MinionFilterStore;
  isFilterable?: boolean;
};

export const GrainTable = observer(function GrainTable({
  values,
  fieldSource,
  filterStore,
  isFilterable = true,
}: GrainTableProps) {
  const { t } = useTranslation();
  const [sorting, setSorting] = useState<SortingState>([{ id: "count", desc: true }]);

  const maxCount = useMemo(
    () => values.reduce((max, item) => Math.max(max, item.count), 0),
    [values]
  );
  const total = useMemo(() => getChartTotal(values), [values]);

  const columns = useMemo(
    () => [
      columnHelper.accessor("value", {
        header: t("dashboard.table-value"),
        enableSorting: false,
        cell: (data) => {
          const value = data.getValue();
          if (value === null || value === undefined || value === "") {
            return null;
          }
          return <span>{valueToText(value, "")}</span>;
        },
        meta: {
          showCopy: true,
          actions: isFilterable
            ? [
                {
                  icon: FilterActionButton.getIcon(),
                  visible: (value) => canApplyFilterByValue(filterStore, fieldSource, value),
                  getPresentation: (value) =>
                    FilterActionButton.getPresentation(
                      hasFilterByValue(filterStore, fieldSource, value)
                    ),
                  onClick: (value) =>
                    applyFilterByValue(filterStore, fieldSource, value, {
                      search: true,
                      mode: "replace-field",
                    }),
                },
              ]
            : undefined,
          tdClassName: styles.grainValueCol,
        },
      }),
      columnHelper.accessor("count", {
        header: t("dashboard.table-count"),
        enableColumnFilter: false,
        meta: {
          tdClassName: styles.grainCountCol,
        },
        cell: (data) => {
          const count = data.getValue();
          const ratio = maxCount > 0 ? count / maxCount : 0;
          return (
            <>
              <span
                className={styles.grainCountBar}
                style={{ "--grain-count-bar-width": `${ratio * 100}%` } as CSSProperties}
              />
              <span className={styles.grainCountValue}>{count}</span>
              <span className={styles.grainCountPercent}>({formatPercent(count, total)})</span>
            </>
          );
        },
      }),
    ],
    [t, fieldSource, filterStore, isFilterable, maxCount, total]
  );

  if (values.length === 0) {
    return <div>{t("dashboard.no-information")}</div>;
  }

  return (
    <FastTable.Listed
      tableId="core-dashboard-grain"
      columns={columns}
      data={values}
      isEmpty={!values.length}
      sorting={sorting}
      onSortingChange={setSorting}
      enableColumnSettings={false}
      hideFooter
    />
  );
});
