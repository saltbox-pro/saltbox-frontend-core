import { apiCoreStore } from "saltbox-core/store/api-core-store";

export async function fetchPolicy(pid: string, signal: AbortSignal) {
  const api = apiCoreStore.policiesApi;
  if (!api) throw new Error("Policies API is unavailable");
  return api.policyRetrieve({ pid }, { signal });
}
