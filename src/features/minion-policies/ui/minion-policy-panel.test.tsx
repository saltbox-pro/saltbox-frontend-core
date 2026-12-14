import type { PolicyMinionForPolicySchema } from "@saltbox/saltbox-core-api-client-next";
import { act } from "react";
import { createRoot } from "react-dom/client";

import { fetchPolicy } from "../api/fetch-policy";
import { MinionPoliciesStore } from "../store/minion-policies-store";

import { MinionPolicyPanel } from "./minion-policy-panel";

jest.mock("../api/fetch-policy", () => ({ fetchPolicy: jest.fn() }));
jest.mock("../api/fetch-minion-policies", () => ({ fetchMinionPolicies: jest.fn() }));
jest.mock("../api/fetch-minion-collections-tree", () => ({
  fetchMinionCollectionsTree: jest.fn(),
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));

function createStore() {
  const store = new MinionPoliciesStore();
  const policy: PolicyMinionForPolicySchema = {
    id: "assignment",
    obj_id: "policy",
    created: "",
    modified: "",
    task: { id: "policy" },
    status: "pending",
  };
  store.groups = [
    { target_collection: { id: "group", slug: "group", title: "Group" }, policies: [policy] },
  ];
  return store;
}

it("opens the owner by obj_id, keeps the source mounted and cancels loading on return", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const load = jest.mocked(fetchPolicy);
  load.mockReturnValueOnce(new Promise(() => undefined));
  const store = createStore();
  const target = document.createElement("div");
  const root = createRoot(target);
  try {
    await act(async () =>
      root.render(
        <MinionPolicyPanel store={store}>
          <input />
        </MinionPolicyPanel>
      )
    );
    const input = target.querySelector("input");
    await act(async () => store.openPolicy("assignment"));
    expect(load).toHaveBeenCalledWith("policy", expect.any(AbortSignal));
    const signal = load.mock.calls[0][1];
    expect(signal.aborted).toBe(false);
    expect(input?.closest("[hidden]")).toBeTruthy();
    act(() => target.querySelector("button")?.click());
    expect(signal.aborted).toBe(true);
    expect(target.querySelector("input")).toBe(input);
    expect(input?.closest("[hidden]")).toBeNull();
    expect(store.selectedPolicy).toBeUndefined();
  } finally {
    act(() => root.unmount());
  }
});

it("uses the current assignment after refresh and clears the view when it disappears", () => {
  const store = createStore();
  store.openPolicy("assignment");
  expect(store.selectedPolicy?.status).toBe("pending");
  const group = store.groups[0];
  store.groups = [
    { ...group, policies: group.policies?.map((item) => ({ ...item, status: "success" })) },
  ];
  expect(store.selectedPolicy?.status).toBe("success");
  store.groups = [];
  expect(store.selectedPolicy).toBeUndefined();
});
