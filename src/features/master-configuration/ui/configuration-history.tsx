import type {
  MastersApi,
  PaginatedResponseConfigurationRevisionInfo,
} from "@saltbox/saltbox-core-api-client";
import { createLoader, FastTable } from "@saltbox/saltbox-frontend-common";
import { createColumnHelper, type PaginationState } from "@tanstack/react-table";
import { observer } from "mobx-react-lite";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { fetchHistoryPage } from "../api/configuration-history";
import { formatTime, formatValue } from "../helpers/configuration";
import { historyRowId, historyRows, type HistoryRow } from "../helpers/history";

import styles from "./configuration.module.css";

type Props = { api: MastersApi; masterId: string; timeZone?: string };
const column = createColumnHelper<HistoryRow>();

export const ConfigurationHistory = observer(function ConfigurationHistory({
  api,
  masterId,
  timeZone,
}: Props) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const [history, setHistory] = useState<PaginatedResponseConfigurationRevisionInfo>();
  const snapshotTotal = useRef<number | undefined>(undefined);
  const [loader] = useState(() =>
    createLoader({
      run: fetchHistoryPage,
      onSuccess: (page) => {
        snapshotTotal.current = page.total;
        setHistory(page);
      },
    })
  );

  useEffect(() => {
    const request = new AbortController();
    setHistory(undefined);
    loader.run(
      api,
      masterId,
      pagination,
      request.signal,
      pagination.pageIndex ? snapshotTotal.current : undefined
    );
    return () => {
      request.abort();
      loader.resetInitial();
    };
  }, [api, masterId, pagination, loader]);

  const rows = useMemo(() => historyRows(history?.data ?? []), [history]);
  const columns = useMemo(
    () => [
      column.accessor("revision", {
        header: t("revision"),
        cell: ({ row: { original: item } }) =>
          item.first ? (
            <div>
              <strong>№ {item.revision}</strong>
              <div className={styles.key}>
                <time dateTime={item.confirmed_at}>{formatTime(item.confirmed_at, timeZone)}</time>
              </div>
              <div className={styles.key}>{item.actor || t("unknownAuthor")}</div>
              {item.result && <div>{t("outcome." + item.result)}</div>}
            </div>
          ) : null,
        meta: {
          width: "23%",
          minWidth: 158,
          ellipsis: false,
          emptyValue: <></>,
          columnTitle: t("revision"),
        },
        enableHiding: false,
      }),
      column.display({
        id: "parameter",
        header: t("parameter"),
        cell: ({
          row: {
            original: { change, revision },
          },
        }) =>
          change ? (
            <div>
              <code>{change.name}</code>
              <div className={styles.key}>
                {change.section === "salt" ? "Salt Master" : "Bridge"} · {t(change.source)}
              </div>
            </div>
          ) : (
            t(revision === 1 ? "initial" : "noChanges")
          ),
        meta: { width: "39%", minWidth: 180, ellipsis: false },
      }),
      ...(["before", "after"] as const).map((key) =>
        column.display({
          id: key,
          header: t(key),
          cell: ({
            row: {
              original: { change },
            },
          }) => (change ? <code>{formatValue(change.values[key])}</code> : null),
          meta: { width: "19%", minWidth: 95, ellipsis: false },
        })
      ),
    ],
    [t, timeZone]
  );

  return (
    <FastTable.Provider>
      <FastTable.Paginated<HistoryRow>
        tableId="core-master-configuration-history"
        columns={columns}
        data={rows}
        getRowGroupKey={(item) => item.revision}
        getRowId={historyRowId}
        isLoading={loader.isLoading}
        loader={loader}
        pagination={pagination}
        total={history?.total ?? 0}
        onLazyLoad={(next) => setPagination(next)}
        locale={{ empty: t("noHistory"), total: t("versionsTotal") }}
      />
    </FastTable.Provider>
  );
});
