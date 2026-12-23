import { groupMinionDetailsTabs, MINION_DETAILS_TAB_KEYS } from "./tabs";

const overview = ["dashboard", "policies", "job-returns"];
const data = ["extra-data", "grains", "pillars"];
const diagnostics = ["services", "processes", "user-sessions", "network"];
const toolkit = ["network", "user-sessions", "processes", "services", "file-manager", "terminal"];

function groupedKeys(...plugins: string[]) {
  const tabs = [...MINION_DETAILS_TAB_KEYS, ...plugins].map((key) => ({ key }));
  return groupMinionDetailsTabs(tabs).map((group) => group.map((tab) => tab.key));
}

describe("groupMinionDetailsTabs", () => {
  it("orders all 13 tabs in four groups regardless of plugin registration order", () => {
    expect(groupedKeys(...toolkit, "remote-desktop")).toEqual([
      overview,
      ["remote-desktop", "terminal", "file-manager"],
      diagnostics,
      data,
    ]);
  });

  it("starts the access group with the terminal without Remote Desktop", () => {
    expect(groupedKeys(...toolkit)).toEqual([
      overview,
      ["terminal", "file-manager"],
      diagnostics,
      data,
    ]);
  });

  it("keeps Remote Desktop and skips the empty diagnostics group without Toolkit", () => {
    expect(groupedKeys("remote-desktop")).toEqual([overview, ["remote-desktop"], data]);
  });

  it("shows only the two built-in groups without plugins", () => {
    expect(groupedKeys()).toEqual([overview, data]);
  });

  it("appends unknown plugins in registration order after the built-in data group", () => {
    expect(groupedKeys("custom-b", "terminal", "custom-a")).toEqual([
      overview,
      ["terminal"],
      data,
      ["custom-b", "custom-a"],
    ]);
  });
});
