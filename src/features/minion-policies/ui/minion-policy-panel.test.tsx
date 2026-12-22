import type { PolicyMinionForPolicySchema } from "@saltbox/saltbox-core-api-client";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { runInAction } from "mobx";
import { observer } from "mobx-react-lite";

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
    task: { id: "policy", created: "2026-03-01T10:00:00Z" },
    status: "pending",
  };
  store.groups = [
    { target_collection: { id: "group", slug: "group", title: "Group" }, policies: [policy] },
  ];
  return store;
}

it("opens the owner by obj_id, keeps the source mounted and cancels loading on return", () => {
  const load = jest.mocked(fetchPolicy);
  load.mockReturnValueOnce(new Promise(() => undefined));
  const store = createStore();
  render(
    <MinionPolicyPanel store={store}>
      <input />
      <MinionPolicyLink assignmentId="assignment" onOpen={store.openPolicy}>
        Policy
      </MinionPolicyLink>
    </MinionPolicyPanel>
  );
  const input = screen.getByRole("textbox");
  const opener = screen.getByRole("button", { name: "Policy" });
  fireEvent.click(opener);
  expect(load).toHaveBeenCalledWith("policy", expect.any(AbortSignal));
  const signal = load.mock.calls[0][1];
  expect(signal.aborted).toBe(false);
  expect(input).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "actions.back" }));
  expect(signal.aborted).toBe(true);
  expect(screen.getByRole("textbox")).toBe(input);
  expect(input).toBeVisible();
  expect(store.selectedPolicy).toBeUndefined();
  expect(opener).toHaveFocus();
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

it("returns focus to the tab when the policy disappears during refresh", () => {
  jest.mocked(fetchPolicy).mockReturnValueOnce(new Promise(() => undefined));
  const store = createStore();
  const Panel = observer(() => (
    <div role="tabpanel" tabIndex={0}>
      <MinionPolicyPanel store={store}>
        {store.groups.length > 0 && (
          <MinionPolicyLink assignmentId="assignment" onOpen={store.openPolicy}>
            Policy
          </MinionPolicyLink>
        )}
      </MinionPolicyPanel>
    </div>
  ));
  render(<Panel />);
  fireEvent.click(screen.getByRole("button", { name: "Policy" }));
  expect(screen.getByRole("button", { name: "actions.back" })).toHaveFocus();
  act(() => {
    runInAction(() => {
      store.groups = [];
    });
  });
  expect(screen.getByRole("tabpanel")).toHaveFocus();
});
