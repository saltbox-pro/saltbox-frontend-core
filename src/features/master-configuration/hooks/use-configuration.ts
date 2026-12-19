import type {
  ConfigurationUpdate,
  MasterConfigurationView,
  MastersApi,
} from "@saltbox/saltbox-core-api-client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { isSuccessfulOperation } from "../helpers/configuration";
import { fieldKey } from "../helpers/editor";
import {
  editSession,
  readConfiguration,
  requestError,
  writeConfiguration,
} from "../service/configuration-service";

function confirms(expected: MasterConfigurationView, current: MasterConfigurationView) {
  const values = new Map(current.parameters.map((row) => [fieldKey(row), row]));
  return expected.parameters.every((row) => {
    const actual = values.get(fieldKey(row));
    if (!("saved" in row.values)) return row.kind !== "custom" || !actual;
    return (
      actual &&
      !actual.pending &&
      actual.values.saved === row.values.saved &&
      "running" in actual.values
    );
  });
}

export function useConfiguration(api: MastersApi | undefined, masterId: string, active: boolean) {
  const [data, setData] = useState<MasterConfigurationView>();
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [lost, setLost] = useState(false);
  const [session, setSession] = useState<string>();
  const editor = useMemo(() => api && editSession(api, masterId), [api, masterId]);
  // Token refresh replaces the clients, but must not restart the session or its timers.
  const clients = useRef({ api, editor });
  const ready = !!api;
  const owner = useRef<string | undefined>(undefined);
  const mounted = useRef(false);
  const sending = useRef(false);
  const pending = useRef<AbortController | undefined>(undefined);
  const expected = useRef<MasterConfigurationView | undefined>(undefined);
  const waiting = result === "restarting";
  const lastConfirmed = useRef(0);
  const writeBlocked = waiting || result === "unconfirmed" || result === "unknown";

  useEffect(() => {
    clients.current = { api, editor };
  }, [api, editor]);

  useEffect(() => {
    if (data?.confirmed_at) {
      lastConfirmed.current = Math.max(lastConfirmed.current, Date.parse(data.confirmed_at));
    }
  }, [data?.confirmed_at]);

  const load = useCallback(
    async (refresh: boolean) => {
      const currentApi = clients.current.api;
      if (!currentApi || sending.current || (!refresh && pending.current)) return;
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      if (refresh) setBusy(true);
      const response = await readConfiguration(currentApi, masterId, refresh, controller.signal);
      if (controller.signal.aborted) return;
      pending.current = undefined;
      setBusy(false);
      setError(response.error);
      const next = response.data;
      if (!next) {
        if (response.error === "forbidden" || response.error === "notFound") setData(undefined);
        return;
      }
      setData(next);
      if (
        refresh &&
        !next.error &&
        next.confirmed_at &&
        Date.parse(next.confirmed_at) > lastConfirmed.current
      ) {
        setResult((previous) =>
          previous === "unconfirmed" || previous === "unknown" ? undefined : previous
        );
      }
      const target = expected.current;
      if (
        target &&
        next.confirmed_at &&
        target.confirmed_at &&
        next.confirmed_at > target.confirmed_at &&
        confirms(target, next)
      ) {
        expected.current = undefined;
        setResult("applied");
      }
    },
    [masterId]
  );

  const cancel = useCallback(() => {
    const id = owner.current;
    owner.current = undefined;
    setSession(undefined);
    setLost(false);
    setError(undefined);
    if (id) editor?.release(id).catch(() => setError("releaseFailed"));
  }, [editor]);

  useEffect(() => {
    if (!active) return;
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current?.abort();
      pending.current = undefined;
      const id = owner.current;
      owner.current = undefined;
      if (id) clients.current.editor?.release(id).catch(() => undefined);
    };
  }, [active, masterId]);

  useEffect(() => {
    if (active && ready) load(false);
  }, [active, ready, load]);

  useEffect(() => {
    if (!session || lost || !active) return;
    let renewing = false;
    const timer = window.setInterval(async () => {
      if (renewing || sending.current) return;
      renewing = true;
      try {
        const currentEditor = clients.current.editor;
        if (!currentEditor) {
          setLost(true);
          return;
        }
        await currentEditor.renew(session);
      } catch {
        if (owner.current === session) setLost(true);
      } finally {
        renewing = false;
      }
    }, 30000);
    return () => window.clearInterval(timer);
  }, [session, lost, active]);

  useEffect(() => {
    if (!isSuccessfulOperation(result)) return;
    const timer = window.setTimeout(() => setResult(undefined), 60000);
    return () => window.clearTimeout(timer);
  }, [result]);

  useEffect(() => {
    if (!waiting || !active) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) load(false);
    }, 3000);
    const timeout = window.setTimeout(() => {
      expected.current = undefined;
      setResult("unconfirmed");
    }, 180000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(timeout);
    };
  }, [waiting, active, load]);

  const begin = async () => {
    if (!editor || sending.current || writeBlocked || owner.current) return false;
    sending.current = true;
    pending.current?.abort();
    pending.current = undefined;
    setBusy(true);
    setResult(undefined);
    try {
      const response = await editor.begin();
      if (!mounted.current) {
        await editor.release(response.session_id);
        return false;
      }
      owner.current = response.session_id;
      setSession(response.session_id);
      setData(response._configuration);
      setError(undefined);
      return true;
    } catch (reason) {
      setError(requestError(reason));
      return false;
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  const submit = async (update: ConfigurationUpdate) => {
    if (
      !api ||
      !data?.editable ||
      lost ||
      writeBlocked ||
      sending.current ||
      (!owner.current && update.action !== "apply")
    )
      return;
    sending.current = true;
    pending.current?.abort();
    pending.current = undefined;
    setBusy(true);
    try {
      const response = await writeConfiguration(api, masterId, {
        ...update,
        session_id: owner.current,
      });
      if (!mounted.current) return;
      if (response.error === "locked" && owner.current) setLost(true);
      if (response.error === "writeUnconfirmed") {
        setError(undefined);
        setResult("unknown");
        return;
      }
      setError(response.error);
      if (response.data) {
        owner.current = undefined;
        setSession(undefined);
        setResult(response.data.result);
        if (response.data.result === "restarting") expected.current = response.data;
        setData(response.data);
      }
      return response.data;
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  return {
    data: writeBlocked && data ? { ...data, editable: false } : data,
    error,
    busy,
    waiting,
    result,
    lost,
    begin,
    cancel,
    submit,
    refresh: () => load(true),
    retry: () => load(false),
  };
}
