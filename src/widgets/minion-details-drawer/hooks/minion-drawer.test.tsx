import { act, useLayoutEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BrowserRouter } from "react-router";

import { useMinionDetailsDrawerTab } from "saltbox-core/features/minion-details/hooks/use-minion-details-drawer-tab";

import { useMinionDrawerSize } from "./use-minion-drawer-size";

jest.mock("react-router", () => {
  const { TextEncoder } = jest.requireActual("node:util");
  Object.assign(globalThis, { TextEncoder });
  return jest.requireActual("react-router");
});
jest.mock("saltbox-core/store", () => ({
  appStore: { pluginsStore: { plugins: { "minion.detail.tabs": [{ key: "file-manager" }] } } },
}));

const onWidth = jest.fn();
let root: Root;
let size: ReturnType<typeof useMinionDrawerSize>;
let tab: ReturnType<typeof useMinionDetailsDrawerTab>;
const initialWidth = window.innerWidth;
const initialUrl = window.location.href;

function Probe({ open, linked, never }: { open: boolean; linked: boolean; never: boolean }) {
  size = useMinionDrawerSize(open, linked);
  useLayoutEffect(() => {
    if (open) onWidth(size.maxWidth);
  });
  tab = useMinionDetailsDrawerTab(open, { is_never_active: never, is_not_active: never }, linked);
  return null;
}
function render(open: boolean, linked = false, never = false) {
  act(() =>
    root.render(
      <BrowserRouter>
        <Probe open={open} linked={linked} never={never} />
      </BrowserRouter>
    )
  );
}
function resize(width: number) {
  Object.assign(window, { innerWidth: width });
  act(() => {
    window.dispatchEvent(new Event("resize"));
  });
}
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  root = createRoot(document.createElement("div"));
  onWidth.mockClear();
  resize(1600);
});
afterEach(() => {
  act(() => root.unmount());
  window.history.replaceState(null, "", initialUrl);
  resize(initialWidth);
});

it("preserves the current section and collection URL across resizes and resets on close", () => {
  window.history.replaceState(null, "", "/core/minions/root?tab=list");
  render(true);
  act(() => tab.onTabChange("job-returns"));
  act(() => size.toggle());
  expect(size.minWidth).toBe(1600);
  resize(1430);
  expect(size.minWidth).toBe(1430);
  expect(size.maxWidth).toBe(1430);
  act(() => size.toggle());
  expect(size.minWidth).toBe(1000);
  expect(size.maxWidth).toBe(1334);
  resize(1050);
  expect(size.maxWidth).toBe(1000);
  expect(tab.tabKey).toBe("job-returns");
  expect(window.location.search).toBe("?tab=list");
  act(() => size.toggle());
  render(false);
  render(true);
  expect(size.expanded).toBe(false);
  expect(tab.tabKey).toBe("dashboard");
});

it("opens a linked plugin at full width and keeps the selected section in the URL after collapse", () => {
  window.history.replaceState(
    null,
    "",
    "/core/minions/root/abc?tab=file-manager&path=/tmp&file=demo"
  );
  render(true, true);
  expect(tab.tabKey).toBe("file-manager");
  expect(size.expanded).toBe(true);
  act(() => size.toggle());
  act(() => tab.onTabChange("policies"));
  expect(size.expanded).toBe(false);
  expect(window.location.search).toBe("?tab=policies");
  expect(tab.tabKey).toBe("policies");
  resize(780);
  expect(size.minWidth).toBe(780);
  expect(size.maxWidth).toBe(780);
  expect(size.canToggle).toBe(false);
  resize(1280);
  expect(size.canToggle).toBe(true);
  expect(size.expanded).toBe(false);
});

it("falls back to the dashboard for unavailable linked sections", () => {
  window.history.replaceState(null, "", "/core/minions/root/abc?tab=job-returns");
  render(true, true, true);
  expect(tab.tabKey).toBe("dashboard");
  expect(window.location.search).toBe("?tab=dashboard");
});

it("uses the current viewport on the first frame after resizing a closed drawer", () => {
  render(false);
  resize(1280);
  render(true);
  expect(onWidth).toHaveBeenNthCalledWith(1, 1184);
  expect(size.animateWidth).toBe(false);
  act(() => size.toggle());
  expect(size.animateWidth).toBe(true);
  render(false);
  render(true);
  expect(size.animateWidth).toBe(false);
});
