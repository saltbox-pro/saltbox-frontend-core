import { PolicyModelFromJSON, TaskModelFromJSON } from "@saltbox/saltbox-core-api-client";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes, useNavigate, type NavigateFunction } from "react-router";

import ru from "saltbox-core/locales/ru/base.json";
import { apiCoreStore } from "saltbox-core/store";

import TaskPage from "./index";

jest.mock("saltbox-core/store", () => ({
  get TaskStore() {
    return jest.requireActual("saltbox-core/store/task-store").TaskStore;
  },
  appStore: {},
  apiCoreStore: {
    policiesApi: {
      policyRetrieve: jest.fn(),
      policiesMinions: jest.fn().mockResolvedValue({ data: [], total: 0 }),
      policyRun: jest.fn(),
      policyRestartFailed: jest.fn(),
    },
    tasksApi: {
      taskRetrieve: jest.fn(),
      tasksMinions: jest.fn().mockResolvedValue({ data: [], total: 0 }),
    },
  },
}));
jest.mock("saltbox-core/shared/execution/connect-execution-socket", () => ({
  connectExecutionSocket: () => () => undefined,
}));
jest.mock("saltbox-core/shared/components/minion-base-drawer", () => ({}));
jest.mock("saltbox-core/shared/components/task/task-minions", () => ({ TaskMinions: () => null }));
jest.mock("saltbox-core/features/job-ttl", () => ({ EditableTtl: () => null }));
jest.mock("saltbox-core/shared/components/jobs/open-related-jobs-button", () => ({
  OpenRelatedJobsButton: () => null,
}));
jest.mock("saltbox-core/widgets/task/task-minions-status-filter", () => ({
  TaskMinionStatusFilter: () => null,
}));
jest.mock("saltbox-core/widgets/task/task-status-progress", () => ({
  TaskStatusProgress: () => null,
}));

const policies = jest.mocked(apiCoreStore.policiesApi);
const tasks = jest.mocked(apiCoreStore.tasksApi);
const i18n = createInstance();
const policy = (id: string) =>
  PolicyModelFromJSON({
    id,
    modified: "2026-01-01",
    status: { type: "stopped", data: { reason: "target_query_removed" } },
    minions_count: { failed: 1 },
    target_collection: { id: "K", slug: "servers", title: `Серверы ${id}` },
  });

beforeAll(async () => {
  await i18n.init({
    lng: "ru",
    defaultNS: "base",
    resources: {
      ru: { base: ru, common: { actions: { confirm: "Подтвердить", cancel: "Отмена" } } },
    },
  });
});

beforeEach(() => {
  const getStyle = window.getComputedStyle.bind(window);
  jest.spyOn(window, "getComputedStyle").mockImplementation((element) => getStyle(element));
  policies.policyRetrieve.mockImplementation(async ({ pid }) => policy(pid));
  policies.policyRun.mockImplementation(async ({ pid }) => policy(pid));
  policies.policyRestartFailed.mockImplementation(async ({ pid }) => policy(pid));
  tasks.taskRetrieve.mockResolvedValue(TaskModelFromJSON({ id: "B", status: { type: "created" } }));
});

afterEach(() => jest.restoreAllMocks());

function openPolicy(previousPath = "/core/policy/A") {
  let navigate: NavigateFunction;
  function Navigation() {
    navigate = useNavigate();
    return null;
  }
  const user = userEvent.setup();
  render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[previousPath, "/core/policy/B"]}>
        <Navigation />
        <Routes>
          <Route path="/core/policy/:policyid" element={<TaskPage />} />
          <Route path="/core/task/:taskid" element={<TaskPage />} />
        </Routes>
      </MemoryRouter>
    </I18nextProvider>
  );
  return {
    user,
    openConfirmation: async (action: string) => {
      await waitFor(() => expect(screen.getByTitle(action)).toBeEnabled());
      await user.click(screen.getByTitle(action));
      return screen.findByRole("dialog");
    },
    back: () =>
      act(async () => {
        await navigate(-1);
      }),
  };
}

it.each([
  [ru.task.run, "/core/policy/A"],
  [ru.task["restart-failed"], "/core/policy/A"],
  [ru.task.run, "/core/task/B"],
])("cancels the pending %s on navigation to %s", async (action, path) => {
  const { openConfirmation, back } = openPolicy(path);
  expect(await openConfirmation(action)).toHaveTextContent("Серверы B");
  await back();
  if (path === "/core/task/B") {
    expect(tasks.taskRetrieve).toHaveBeenCalledWith({ tid: "B" });
  } else {
    expect(policies.policyRetrieve).toHaveBeenLastCalledWith({ pid: "A" });
  }
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(policies.policyRun).not.toHaveBeenCalled();
  expect(policies.policyRestartFailed).not.toHaveBeenCalled();
});

it("names the collection, allows cancellation and only confirms the current policy", async () => {
  const { user, openConfirmation, back } = openPolicy();
  const dialog = within(await openConfirmation(ru.task.run));
  expect(dialog.getByText(/Серверы B/)).toBeInTheDocument();
  await user.click(dialog.getByRole("button", { name: "Отмена" }));
  await waitFor(() => expect(screen.getByTitle(ru.task.run)).toBeEnabled());
  expect(policies.policyRun).not.toHaveBeenCalled();
  await back();
  const current = within(await openConfirmation(ru.task.run));
  expect(current.getByText(/Серверы A/)).toBeInTheDocument();
  await user.click(current.getByRole("button", { name: "Подтвердить" }));
  expect(policies.policyRun).toHaveBeenCalledTimes(1);
  expect(policies.policyRun).toHaveBeenCalledWith({ pid: "A" });
});

it("requires a fresh confirmation for retry after leaving a pending launch", async () => {
  const { user, openConfirmation, back } = openPolicy();
  expect(await openConfirmation(ru.task.run)).toHaveTextContent("Серверы B");
  await back();
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  const dialog = await openConfirmation(ru.task["restart-failed"]);
  expect(dialog).toHaveTextContent("Серверы A");
  expect(policies.policyRestartFailed).not.toHaveBeenCalled();
  await user.click(within(dialog).getByRole("button", { name: "Подтвердить" }));
  expect(policies.policyRun).not.toHaveBeenCalled();
  expect(policies.policyRestartFailed).toHaveBeenCalledTimes(1);
  expect(policies.policyRestartFailed).toHaveBeenCalledWith({ pid: "A", RestartFailedBody: {} });
});
