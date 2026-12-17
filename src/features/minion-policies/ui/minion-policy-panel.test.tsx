import type { PolicyMinionForPolicySchema } from "@saltbox/saltbox-core-api-client";
import { runInAction } from "mobx";
import { act } from "react";
import { createRoot } from "react-dom/client";

import { fetchMinionPolicies } from "../api/fetch-minion-policies";
import { fetchPolicy } from "../api/fetch-policy";
import { MinionPoliciesStore } from "../store/minion-policies-store";

import { MinionPolicyLink } from "./minion-policy-link";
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
  const store = new MinionPoliciesStore("client");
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
  const target = document.body.appendChild(document.createElement("div"));
  const root = createRoot(target);
  try {
    await act(async () =>
      root.render(
        <MinionPolicyPanel store={store}>
          <input />
          <MinionPolicyLink assignmentId="assignment" onOpen={store.openPolicy}>
            Policy
          </MinionPolicyLink>
        </MinionPolicyPanel>
      )
    );
    const input = target.querySelector("input");
    const opener = target.querySelector("button");
    await act(async () => target.querySelector("button")?.click());
    expect(load).toHaveBeenCalledWith("policy", expect.any(AbortSignal));
    const signal = load.mock.calls[0][1];
    expect(signal.aborted).toBe(false);
    expect(input?.closest("[hidden]")).toBeTruthy();
    act(() =>
      target.querySelector<HTMLButtonElement>('button[aria-label="actions.back"]')?.click()
    );
    expect(signal.aborted).toBe(true);
    expect(target.querySelector("input")).toBe(input);
    expect(input?.closest("[hidden]")).toBeNull();
    expect(store.selectedPolicy).toBeUndefined();
    expect(document.activeElement).toBe(opener);
  } finally {
    act(() => root.unmount());
    target.remove();
  }
});

it("updates the selected assignment but does not reopen it after it disappears", async () => {
  const store = createStore();
  store.openPolicy("assignment");
  expect(store.selectedPolicy?.status).toBe("pending");
  const group = store.groups[0];
  store.groups = [
    { ...group, policies: group.policies?.map((item) => ({ ...item, status: "success" })) },
  ];
  expect(store.selectedPolicy?.status).toBe("success");
  jest.mocked(fetchMinionPolicies).mockResolvedValueOnce([]).mockResolvedValueOnce([group]);
  await store.policiesLoad.run("client");
  expect(store.selectedPolicy).toBeUndefined();
  await store.policiesLoad.run("client");
  expect(store.groups).toHaveLength(1);
  expect(store.selectedPolicy).toBeUndefined();
});

it("returns focus to the tab when the policy disappears during refresh", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  jest.mocked(fetchPolicy).mockReturnValueOnce(new Promise(() => undefined));
  const store = createStore();
  const target = document.body.appendChild(document.createElement("div"));
  const root = createRoot(target);
  try {
    const renderPanel = () =>
      root.render(
        <div role="tabpanel" tabIndex={0}>
          <MinionPolicyPanel store={store}>
            {store.groups.length > 0 && (
              <MinionPolicyLink assignmentId="assignment" onOpen={store.openPolicy}>
                Policy
              </MinionPolicyLink>
            )}
          </MinionPolicyPanel>
        </div>
      );
    act(renderPanel);
    const opener = target.querySelector("button");
    act(() => opener?.click());
    expect(document.activeElement?.getAttribute("aria-label")).toBe("actions.back");
    act(() => {
      runInAction(() => {
        store.groups = [];
      });
      renderPanel();
    });
    expect(document.activeElement).toBe(target.querySelector('[role="tabpanel"]'));
  } finally {
    act(() => root.unmount());
    target.remove();
  }
});
