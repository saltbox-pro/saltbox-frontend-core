import { MinionDetailSchemaFromJSON } from "@saltbox/saltbox-core-api-client";
import { publish, UiEvent } from "@saltbox/saltbox-frontend-common";
import { act, renderHook, waitFor } from "@testing-library/react";

import { apiCoreStore } from "saltbox-core/store";

import { useMinionDetailsDrawer } from "./use-minion-details-drawer";

jest.mock("saltbox-core/store", () => ({
  apiCoreStore: { minionsApi: { minionGetByMasterAndId: jest.fn() } },
}));
jest.mock("saltbox-core/features/minion-details", () =>
  jest.requireActual("saltbox-core/features/minion-details/hooks/use-on-minion-data-refreshed")
);

const read = jest.mocked(apiCoreStore.minionsApi.minionGetByMasterAndId);
const openedArg = { masterId: "master", minionId: "client" };
const client = MinionDetailSchemaFromJSON({ id: "new", minion_id: "client", master: "master" });
const success = (minionInnerId: string) =>
  publish(UiEvent.MinionDataRefreshed, {
    minionId: "client",
    saltMaster: "master",
    minionInnerId,
    taskId: "T",
  });

it.each(["before", "after"])(
  "ignores a previous registration's success %s loading a drawer opened by master",
  async (timing) => {
    let resolve: (value: typeof client) => void;
    read.mockResolvedValue(client).mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    const { result } = renderHook(() => useMinionDetailsDrawer({ isOpened: true, openedArg }));
    if (timing === "before") success("old");
    await act(async () => resolve(client));
    expect(result.current.resolvedInnerId).toBe("new");
    if (timing === "after") await act(async () => success("old"));
    expect(read).toHaveBeenCalledTimes(1);

    await act(async () => success("new"));
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  }
);
