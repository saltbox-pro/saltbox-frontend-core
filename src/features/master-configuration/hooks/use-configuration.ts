import type {
  ConfigurationUpdate,
  MasterConfigurationView,
  MastersApi,
} from "@saltbox/saltbox-core-api-client";
import { parseApiDatetime } from "@saltbox/saltbox-frontend-common";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { isPendingOperation } from "../helpers/configuration";
import { createConfigurationWriter, readConfiguration } from "../service/configuration-service";

import { useExpired } from "./use-expired";

const operationPollIntervalMs = 3000;
const snapshotLifetimeMs = 10 * 60 * 1000;

export function useConfiguration(api: MastersApi | undefined, masterId: string, active: boolean) {
  const [data, setData] = useState<MasterConfigurationView>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const writer = useMemo(() => createConfigurationWriter(masterId), [masterId]);
  const pending = useRef<{ controller: AbortController; background: boolean } | undefined>(
    undefined
  );
  const writing = useRef(false);

  const load = useCallback(
    async (refresh: boolean, update?: ConfigurationUpdate) => {
      if (!api || writing.current) return;
      const background = !refresh && !update;
      if (pending.current) {
        if (background || !pending.current.background) return;
        pending.current.controller.abort();
      }
      const controller = new AbortController();
      if (update) writing.current = true;
      else pending.current = { controller, background };
      if (!background) setBusy(true);
      try {
        const result = update
          ? await writer.submit(api, update)
          : await readConfiguration(api, masterId, refresh, controller.signal);
        if (controller.signal.aborted) return;
        if (result.data) {
          if (!update) writer.observe(result.data);
          setData(result.data);
        } else if (result.error === "forbidden" || result.error === "notFound") {
          setData(undefined);
        } else if (!update) {
          setData((previous) => previous && { ...previous, editable: false });
        }
        setError(result.error);
        if (!result.error) return result.data;
      } finally {
        if (!controller.signal.aborted) {
          writing.current = false;
          pending.current = undefined;
          setBusy(false);
        }
      }
    },
    [api, masterId, writer]
  );

  useEffect(() => {
    if (!active || !api) return;
    load(false);
    return () => {
      pending.current?.controller.abort();
      if (!writing.current) setBusy(false);
      pending.current = undefined;
    };
  }, [active, api, load]);

  const waiting = isPendingOperation(data?.operation?.result);
  useEffect(() => {
    if (!active || !api || !waiting) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) load(false);
    }, operationPollIntervalMs);
    return () => window.clearInterval(timer);
  }, [active, api, load, waiting]);

  const expiresAt = data?.confirmed_at
    ? parseApiDatetime(data.confirmed_at).valueOf() + snapshotLifetimeMs
    : undefined;
  const expired = useExpired(expiresAt, active);
  const editable = !!api && data?.editable && !data.error && !data.stale && !expired && !waiting;
  return {
    data:
      data && (expired || (data.editable && !editable))
        ? { ...data, stale: data.stale || expired, editable: false }
        : data,
    error,
    busy,
    waiting,
    submit: async (update: ConfigurationUpdate) => {
      if (editable && (expiresAt === undefined || Date.now() < expiresAt))
        return load(false, update);
    },
    refresh: () => load(true),
    retry: () => load(false),
  };
}
