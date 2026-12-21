import type { MasterViewSchema } from "@saltbox/saltbox-core-api-client";
import { EMPTY_VALUE } from "@saltbox/saltbox-frontend-common";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

it.each([
  ["new", ["rename", "accept", "reject"]],
  ["accepted", ["rename", "reject"]],
  ["rejected", ["rename", "accept"]],
  ["keys_stale", ["rename"]],
] as const)("shows actions in order for controller status %s", async (status, actions) => {
  const changeStatus = jest.fn().mockResolvedValue(undefined);
  const rename = jest.fn();
  jest.mocked(mastersStore.hasManualPingTimeout).mockReturnValue(true);
  const user = userEvent.setup();
  render(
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

  const actionButton = screen.getByRole("button", { name: "masters.table-actions" });
  const link = screen.queryByRole("link", { name: "Test controller" });
  const warning = screen.queryByRole("button", { name: "masters.manual-ping-timeout" });
  expect(screen.getByRole("heading", { name: "Test controller", level: 2 })).toBeVisible();
  expect(screen.getByText("salt master")).toBeVisible();
  expect(screen.getByText("masters.availability-checked")).toBeVisible();
  if (status === "accepted") {
    expect(link).toHaveAttribute("href", "/core/masters/salt%20master");
    expect(link).not.toContainElement(actionButton);
    expect(screen.getByText(master.availability_checked_at!)).toBeVisible();
    expect(warning).toBeVisible();
  } else {
    expect(link).not.toBeInTheDocument();
    expect(screen.getByText(EMPTY_VALUE)).toBeVisible();
    expect(warning).not.toBeInTheDocument();
  }
  await user.click(actionButton);
  const items = await screen.findAllByRole("menuitem");
  expect(items).toHaveLength(actions.length);
  actions.forEach((action, index) => {
    expect(items[index]).toHaveTextContent(
      action === "rename" ? "masters.rename" : `masters.table-${action}`
    );
  });
  if (status === "new" || status === "accepted") {
    await user.click(screen.getByRole("menuitem", { name: /masters.table-reject/ }));
    expect(changeStatus).not.toHaveBeenCalled();
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    const [confirmation] = mockConfirm.mock.calls[0];
    expect(confirmation.icon).toBeNull();
    expect(confirmation.okButtonProps.danger).toBe(true);
    const request = confirmation.onOk();
    expect(changeStatus).toHaveBeenCalledWith(master.id, mastersStore.rejectMaster);
    expect(request).toBe(changeStatus.mock.results[0].value);
    await user.click(actionButton);
  }
  if (status === "new" || status === "rejected") {
    await user.click(await screen.findByRole("menuitem", { name: /masters.table-accept/ }));
    expect(changeStatus).toHaveBeenCalledWith(master.id, mastersStore.acceptMaster);
    await user.click(actionButton);
  }
  await user.click(await screen.findByRole("menuitem", { name: /masters.rename/ }));
  expect(rename).toHaveBeenCalledWith({ ...master, status });
  expect(screen.getByRole("article")).toBeInTheDocument();
  if (link) {
    await user.click(link);
    expect(await screen.findByText("Controller details")).toBeVisible();
  }
});
