import { PolicyListResponseSchemaFromJSON } from "@saltbox/saltbox-core-api-client";
import { flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { render, screen } from "@testing-library/react";

import { ExecutionKind } from "saltbox-core/shared/execution";

import { useTaskTableColumns } from "./use-task-table-columns";

jest.mock("saltbox-core/store", () => ({}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "ru" } }),
}));

const rows = [PolicyListResponseSchemaFromJSON({ id: "p", modified: "2026-01-01" })];

function PolicyStatus() {
  const columns = useTaskTableColumns({ executionKind: ExecutionKind.Policy });
  const table = useReactTable({ data: rows, columns, getCoreRowModel: getCoreRowModel() });
  const cell = table
    .getRowModel()
    .rows[0].getAllCells()
    .find((item) => item.column.id === "status.type");
  return <div role="cell">{flexRender(cell.column.columnDef.cell, cell.getContext())}</div>;
}

it("renders a policy without status or a migration alert", () => {
  render(<PolicyStatus />);
  expect(screen.getByRole("cell")).not.toBeEmptyDOMElement();
  expect(screen.queryByRole("img", { name: "task.policy-blocked" })).not.toBeInTheDocument();
});
