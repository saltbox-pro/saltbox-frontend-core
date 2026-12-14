import {
  type MasterConfigurationView,
  type MastersApi,
  type ConfigurationUpdate,
  ResponseError,
} from "@saltbox/saltbox-core-api-client-next";
import { useCallback, useEffect, useRef, useState } from "react";

export function requestError(error: unknown) {
  if (error instanceof ResponseError) {
    if ([401, 403].includes(error.response.status)) return "forbidden";
    if (error.response.status === 409) return "conflict";
    if (error.response.status === 422) return "invalid";
    if (error.response.status === 404) return "notFound";
  }
  return "failed";
}

export function useConfiguration(api: MastersApi | undefined, masterId: string, active: boolean) {
  const [data, setData] = useState<MasterConfigurationView>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | undefined>(undefined);

  const load = useCallback(
    async (refresh: boolean, update?: ConfigurationUpdate) => {
      if (!api || pending.current) return;
      const controller = new AbortController();
      const { signal } = controller;
      pending.current = controller;
      if (refresh || update) setBusy(true);
      try {
        const params = { master_id: masterId };
        const next = await (update
          ? api.masterConfigurationUpdate({ ...params, ConfigurationUpdate: update }, { signal })
          : refresh
            ? api.masterConfigurationRefresh(params, { signal })
            : api.masterConfigurationGet(params, { signal }));
        if (!signal.aborted) {
          setData(next);
          setError(undefined);
          return next;
        }
      } catch (reason) {
        if (!signal.aborted) {
          const message = requestError(reason);
          if (message === "forbidden" || message === "notFound") setData(undefined);
          if (message === "conflict") {
            const latest = await api
              .masterConfigurationGet({ master_id: masterId }, { signal })
              .catch(() => undefined);
            if (signal.aborted) return;
            if (latest) setData(latest);
          }
          setError(message);
        }
      } finally {
        if (!signal.aborted) {
          pending.current = undefined;
          setBusy(false);
        }
      }
    },
    [api, masterId]
  );

  useEffect(() => {
    if (!active || !api) return;
    load(false);
    return () => {
      pending.current?.abort();
      setBusy(false);
      pending.current = undefined;
    };
  }, [active, api, load]);

  const waiting = ["sending", "unknown", "restarting"].includes(data?.operation?.result || "");
  useEffect(() => {
    if (!active || !api) return;
    const timer = window.setInterval(
      () => {
        if (!document.hidden) load(waiting);
      },
      waiting ? 3000 : 60000
    );
    return () => window.clearInterval(timer);
  }, [active, api, load, waiting]);

  return {
    data,
    error,
    busy,
    waiting,
    submit: (update: ConfigurationUpdate) => load(false, update),
    refresh: () => load(true),
    retry: () => load(false),
  };
}
