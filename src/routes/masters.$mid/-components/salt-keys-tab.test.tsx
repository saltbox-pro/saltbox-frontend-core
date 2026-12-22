import { SaltKeyStatusType } from "@saltbox/saltbox-core-api-client";
import { act, render, screen } from "@testing-library/react";

import { SaltKeysStore } from "saltbox-core/store";

import { SaltKeysTab } from "./salt-keys-tab";

const mockSaltKeysList = jest.fn();

jest.mock("saltbox-core/store", () => ({
  ...jest.requireActual("saltbox-core/store/salt-keys-store"),
  apiCoreStore: { saltKeysApi: { saltKeysList: () => mockSaltKeysList() } },
}));

jest.mock("saltbox-core/features/masters", () => ({ SaltKeyStatusBadge: () => null }));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock("@saltbox/saltbox-frontend-common", () => ({
  createLoader: jest.requireActual("@saltbox/saltbox-frontend-common").createLoader,
  createSelectColumn: jest.fn(),
  FastTable: {
    Provider: jest.requireActual("react").Fragment,
    Toolbar: () => null,
    Paginated: () => null,
  },
  ActionDropdown: ({ disabled }: { disabled: boolean }) => (
    <button disabled={disabled}>Actions</button>
  ),
}));

it("blocks actions on the previous selection until the key list has refreshed", async () => {
  const store = new SaltKeysStore();
  const key = { minion_id: "first", salt_master: "master", status: SaltKeyStatusType.Unaccepted };
  mockSaltKeysList.mockResolvedValueOnce({ data: [key] });
  await store.loadSaltKeys("master");
  store.setSelection({ [store.pagedKeys[0]._index]: true });
  const props = {
    store,
    drawer: { activeRowId: null, mainContentRef: { current: null } },
    isSendingAction: false,
    onRowClick: jest.fn(),
    onAcceptSelected: jest.fn(),
    onRejectSelected: jest.fn(),
    onDeleteSelected: jest.fn(),
    onAcceptAll: jest.fn(),
    onRejectAll: jest.fn(),
    onDeleteAll: jest.fn(),
  };
  const { rerender } = render(<SaltKeysTab {...props} />);
  const actions = screen.getByRole("button", { name: "Actions" });
  expect(actions).toBeEnabled();

  mockSaltKeysList.mockResolvedValueOnce({
    data: [{ ...key, status: SaltKeyStatusType.Accepted }],
  });
  let refresh: Promise<void>;
  act(() => {
    refresh = store.refresh();
  });
  expect(actions).toBeDisabled();
  await act(async () => refresh);
  expect(store.hasSelection).toBe(false);
  expect(actions).toBeEnabled();

  rerender(<SaltKeysTab {...props} isSendingAction />);
  expect(actions).toBeDisabled();
});
