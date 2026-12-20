import { render, screen } from "@testing-library/react";

import { ExecutionStatus } from "saltbox-core/shared/execution";

import { TaskStatusBadge } from "./task-status-badge";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

it.each([
  { status: ExecutionStatus.WaitMinions, reason: undefined, label: "task.wait-minions" },
  { status: ExecutionStatus.Stopping, reason: "timeout", label: "task.stopping-by-ttl" },
  { status: ExecutionStatus.Stopped, reason: "timeout", label: "task.stopped-by-ttl" },
  { status: ExecutionStatus.Stopped, reason: "manual", label: "task.stopped" },
])("renders $label for $status with reason $reason", ({ status, reason, label }) => {
  render(<TaskStatusBadge status={status} reason={reason} />);
  expect(screen.getByText(label)).toBeInTheDocument();
});
