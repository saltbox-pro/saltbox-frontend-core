import type { MasterViewSchema } from "@saltbox/saltbox-core-api-client";
import { EMPTY_VALUE } from "@saltbox/saltbox-frontend-common";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";

import { mastersStore } from "saltbox-core/store";

import { MasterCard } from "./master-card";

const mockConfirm = jest.fn();

jest.mock("@saltbox/saltbox-frontend-common", () => ({
  Dropdown: jest.requireActual("antd").Dropdown,
  Modal: { useModal: () => [{ confirm: mockConfirm }, null] },
  EMPTY_VALUE: "common-empty-value",
  StatusBadge: () => null,
  formatTimeByUserTZ: (value: string) => value,
}));

jest.mock("react-router", () => {
  const { TextEncoder } = jest.requireActual("node:util");
  Object.assign(globalThis, { TextEncoder });
  return jest.requireActual("react-router");
});

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string, values?: { id: string }) => values?.id ?? key }),
}));

jest.mock("saltbox-core/store", () => ({
  mastersStore: {
    acceptMaster: jest.fn(),
    rejectMaster: jest.fn(),
    isMasterChanging: () => false,
    isPinging: false,
    hasManualPingTimeout: jest.fn(),
  },
}));

const master: MasterViewSchema = {
  id: "master-record",
  master_id: "salt master",
  title: "Test controller",
  availability_checked_at: "2026-12-13T10:00:00Z",
  availability: "available",
  created: "2026-11-26T06:16:32Z",
  modified: "2026-12-01T05:32:57Z",
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

it.each([
  ["new", ["rename", "accept", "reject"]],
  ["accepted", ["rename", "reject"]],
  ["rejected", ["rename", "accept"]],
  ["keys_stale", ["rename"]],
] as const)("shows actions in order for controller status %s", async (status, actions) => {
  const changeStatus = jest.fn().mockResolvedValue(undefined);
  const rename = jest.fn();
  jest.mocked(mastersStore.hasManualPingTimeout).mockReturnValue(true);
  await act(async () => {
    root.render(
      <MemoryRouter>
        <Routes>
          <Route
            path="/"
            element={
              <MasterCard
                master={{ ...master, status }}
                onChangeStatus={changeStatus}
                onRename={rename}
              />
            }
          />
          <Route path="/core/masters/:id" element={<p>Controller details</p>} />
        </Routes>
      </MemoryRouter>
    );
  });

  const actionButton = container.querySelector<HTMLButtonElement>(
    'button[aria-label="masters.table-actions"]'
  );
  expect(container.querySelector("a")?.getAttribute("href")).toBe(
    status === "accepted" ? "/core/masters/salt%20master" : undefined
  );

  expect(container.querySelector("h2")?.textContent).toBe("Test controller");
  expect(container.textContent).toContain("salt master");
  const checkDate = [...container.querySelectorAll("dt")].find(
    (term) => term.textContent === "masters.availability-checked"
  );
  expect(checkDate?.nextElementSibling?.textContent).toBe(
    status === "accepted" ? master.availability_checked_at : EMPTY_VALUE
  );
  expect(container.querySelector('button[aria-label="masters.manual-ping-timeout"]') !== null).toBe(
    status === "accepted"
  );
  expect(actionButton?.closest("a")).toBeNull();
  await act(async () => actionButton?.click());

  const items = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  expect(items.map((item) => item.textContent)).toEqual(
    actions.map((action) => (action === "rename" ? "masters.rename" : `masters.table-${action}`))
  );

  if (status === "new" || status === "accepted") {
    const reject = items[actions.indexOf("reject")];
    await act(async () => reject.click());
    expect(changeStatus).not.toHaveBeenCalled();
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    const [confirmation] = mockConfirm.mock.calls[0];
    expect(confirmation.icon).toBeNull();
    expect(confirmation.okButtonProps.danger).toBe(true);
    const request = confirmation.onOk();
    expect(changeStatus).toHaveBeenCalledWith(master.id, mastersStore.rejectMaster);
    expect(request).toBe(changeStatus.mock.results[0].value);
    await act(async () => actionButton?.click());
  }
  if (status === "new" || status === "rejected") {
    await act(async () => items[actions.indexOf("accept")].click());
    expect(changeStatus).toHaveBeenCalledWith(master.id, mastersStore.acceptMaster);
    await act(async () => actionButton?.click());
  }
  await act(async () => items[actions.indexOf("rename")].click());
  expect(rename).toHaveBeenCalledWith({ ...master, status });
  expect(container.querySelector("article")).not.toBeNull();

  const link = container.querySelector("a");
  if (link) {
    await act(async () => link.click());
    expect(container.textContent).toBe("Controller details");
  }
});
