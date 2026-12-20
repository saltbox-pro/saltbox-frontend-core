import {
  TaskTargetingMasterSchemaFromJSON,
  type TaskTargetingMasterSchema,
} from "@saltbox/saltbox-core-api-client";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { observer } from "mobx-react-lite";
import { useEffect } from "react";

import { ExecutionKind } from "saltbox-core/shared/execution";

import { taskCreationService, type TargetingMastersRequest } from "../service";

import { useTaskTargetingMasters } from "./use-task-targeting-masters";

jest.mock("saltbox-core/store", () => ({ apiCoreStore: {} }));

afterEach(() => jest.restoreAllMocks());

const Preview = observer(
  ({
    body,
    kind = ExecutionKind.Task,
  }: {
    body: TargetingMastersRequest;
    kind?: ExecutionKind;
  }) => {
    const { loader, summary } = useTaskTargetingMasters(body, kind);
    useEffect(() => {
      loader.bind();
      return () => loader.unbind();
    }, [loader]);
    return (
      <>
        <span>
          {loader.status} / {summary.totalMinions} / {summary.neverActiveMinions}
        </span>
        {loader.status === "error" && <button onClick={loader.retry}>Retry</button>}
      </>
    );
  }
);

it("keeps an equivalent preview but reloads for a different template or execution kind", async () => {
  const load = jest.spyOn(taskCreationService, "loadTargetingMasters").mockResolvedValue([]);
  const request = (id: string) => ({
    targeting: { collection_slug: "K" },
    task_template_id: id,
  });
  const { rerender } = render(<Preview body={request("A")} />);
  expect(await screen.findByText("success / 0 / 0")).toBeInTheDocument();
  rerender(<Preview body={request("A")} />);
  expect(load).toHaveBeenCalledTimes(1);

  rerender(<Preview body={request("B")} />);
  expect(await screen.findByText("success / 0 / 0")).toBeInTheDocument();
  rerender(<Preview body={request("B")} kind={ExecutionKind.Policy} />);
  expect(await screen.findByText("success / 0 / 0")).toBeInTheDocument();
  expect(load.mock.calls).toEqual([
    [request("A"), ExecutionKind.Task],
    [request("B"), ExecutionKind.Task],
    [request("B"), ExecutionKind.Policy],
  ]);
});

it("recalculates the preview for a namesake on another controller", async () => {
  const load = jest.spyOn(taskCreationService, "loadTargetingMasters").mockResolvedValue([]);
  const request = (master: string) => ({
    targeting: { collection_slug: "K", minions: [{ minion_id: "pc", salt_master: master }] },
  });
  const { rerender } = render(<Preview body={request("m1")} />);
  expect(await screen.findByText("success / 0 / 0")).toBeInTheDocument();
  rerender(<Preview body={request("m2")} />);
  expect(await screen.findByText("success / 0 / 0")).toBeInTheDocument();
  expect(load).toHaveBeenCalledTimes(2);
  expect(load).toHaveBeenLastCalledWith(request("m2"), ExecutionKind.Task);
});

it("only retries a failed preview for unchanged targets on explicit request", async () => {
  const user = userEvent.setup();
  const load = jest
    .spyOn(taskCreationService, "loadTargetingMasters")
    .mockRejectedValueOnce(new Error("network"))
    .mockResolvedValue([]);
  const request = () => ({ targeting: { collection_slug: "K", query: { active: true } } });
  const { rerender } = render(<Preview body={request()} />);
  const retry = await screen.findByRole("button", { name: "Retry" });
  rerender(<Preview body={request()} />);
  expect(load).toHaveBeenCalledTimes(1);
  await user.click(retry);
  expect(await screen.findByText("success / 0 / 0")).toBeInTheDocument();
  expect(load).toHaveBeenCalledTimes(2);
  expect(load).toHaveBeenLastCalledWith(request(), ExecutionKind.Task);
});

it("ignores an earlier preview and does not display stale counts after failure", async () => {
  let resolvePreview: (rows: TaskTargetingMasterSchema[]) => void;
  const slow = new Promise<TaskTargetingMasterSchema[]>((resolve) => {
    resolvePreview = resolve;
  });
  const load = jest
    .spyOn(taskCreationService, "loadTargetingMasters")
    .mockReturnValueOnce(slow)
    .mockResolvedValueOnce([
      TaskTargetingMasterSchemaFromJSON({ minions_count: 3, never_active_minions_count: 2 }),
    ])
    .mockRejectedValueOnce(new Error("bad query"));
  const { rerender } = render(<Preview body={{ targeting: { collection_slug: "A" } }} />);
  rerender(<Preview body={{ targeting: { collection_slug: "A" } }} />);
  expect(load).toHaveBeenCalledTimes(1);
  rerender(<Preview body={{ targeting: { collection_slug: "B" } }} />);
  expect(await screen.findByText("success / 3 / 2")).toBeInTheDocument();
  await act(async () => resolvePreview([]));
  expect(screen.getByText("success / 3 / 2")).toBeInTheDocument();
  rerender(<Preview body={{ targeting: { collection_slug: "C" } }} />);
  expect(await screen.findByText(/error \/ 0 \/ 0/)).toBeInTheDocument();
});
