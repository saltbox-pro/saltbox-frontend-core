import {
  type MasterConfigurationView,
  type MastersApi,
  type ConfigurationUpdate,
  ResponseError,
} from "@saltbox/saltbox-core-api-client";
import isEqual from "lodash-es/isEqual";

function requestError(error: unknown) {
  if (error instanceof ResponseError) {
    if ([401, 403].includes(error.response.status)) return "forbidden";
    if (error.response.status === 409) return "conflict";
    if (error.response.status === 422) return "invalid";
    if (error.response.status === 404) return "notFound";
  }
  return "failed";
}

type Result = { data?: MasterConfigurationView; error?: string };

export async function readConfiguration(
  api: MastersApi,
  masterId: string,
  refresh: boolean,
  signal: AbortSignal
): Promise<Result> {
  const params = { master_id: masterId };
  try {
    const data = await (refresh
      ? api.masterConfigurationRefresh(params, { signal })
      : api.masterConfigurationGet(params, { signal }));
    return { data };
  } catch (reason) {
    return { error: requestError(reason) };
  }
}

// Scoped to the mounted controller. A lost response must not turn a retry into a new operation.
export function createConfigurationWriter(masterId: string) {
  let uncertain: ConfigurationUpdate | undefined;
  const latest = (api: MastersApi) => api.masterConfigurationGet({ master_id: masterId });
  function observe(data: MasterConfigurationView) {
    if (uncertain && data.operation?.operation_id === uncertain.operation_id) uncertain = undefined;
  }

  async function submit(api: MastersApi, update: ConfigurationUpdate): Promise<Result> {
    if (uncertain) {
      let data: MasterConfigurationView;
      try {
        data = await latest(api);
      } catch (reason) {
        const error = requestError(reason);
        return { error: error === "failed" ? "writeUnconfirmed" : error };
      }
      const same = isEqual({ ...update, operation_id: uncertain.operation_id }, uncertain);
      if (data.operation?.operation_id === uncertain.operation_id) {
        uncertain = undefined;
        return same ? { data } : { data, error: "conflict" };
      }
      if (
        !data.editable ||
        data.revision !== update.revision ||
        data.edit_token !== update.edit_token
      )
        return { data, error: "conflict" };
      if (same) update = uncertain;
    }
    try {
      const data = await api.masterConfigurationUpdate({
        master_id: masterId,
        ConfigurationUpdate: update,
      });
      if (data.operation && data.operation.operation_id !== update.operation_id) {
        uncertain = update;
        return { data, error: "writeUnconfirmed" };
      }
      uncertain = undefined;
      return { data };
    } catch (reason) {
      const error = requestError(reason);
      uncertain = error === "failed" ? update : undefined;
      if (!uncertain && error !== "conflict") return { error };
      const data = await latest(api).catch(() => undefined);
      if (uncertain && data?.operation?.operation_id === update.operation_id) {
        uncertain = undefined;
        return { data };
      }
      return { data, error: uncertain ? "writeUnconfirmed" : error };
    }
  }
  return { submit, observe };
}
