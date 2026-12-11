import { apiCoreStore } from "saltbox-core/store";

export async function renameMaster(id: string, title: string) {
  const mastersApi = apiCoreStore.mastersApi;
  if (!mastersApi) throw new Error("Masters API is not available");

  return mastersApi.masterRename({ mid: id, MasterRenameSchema: { title } });
}
