import {
  type MasterConfigurationView,
  type MastersApi,
  type ConfigurationUpdate,
  ResponseError,
} from "@saltbox/saltbox-core-api-client";

export function requestError(error: unknown) {
  if (error instanceof ResponseError) {
    if ([401, 403].includes(error.response.status)) return "forbidden";
    if (error.response.status === 409) return "locked";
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

export async function writeConfiguration(
  api: MastersApi,
  masterId: string,
  update: ConfigurationUpdate
): Promise<Result> {
  try {
    return {
      data: await api.masterConfigurationUpdate({
        master_id: masterId,
        ConfigurationUpdate: update,
      }),
    };
  } catch (reason) {
    const error = requestError(reason);
    return { error: error === "failed" ? "writeUnconfirmed" : error };
  }
}

export function editSession(api: MastersApi, masterId: string) {
  const params = (session_id: string) => ({
    master_id: masterId,
    EditSessionSchema: { session_id },
  });
  return {
    begin: () => api.masterConfigurationEdit({ master_id: masterId }),
    renew: (id: string) => api.masterConfigurationRenew(params(id)),
    release: (id: string) => api.masterConfigurationRelease(params(id)),
  };
}
