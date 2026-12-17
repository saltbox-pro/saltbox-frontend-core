import { getMinionActivityStatus } from "./minion-activity";

it("keeps the first contact status even when presence is unknown", () => {
  expect(getMinionActivityStatus({ is_never_active: true, presence_status: "unknown" })).toBe(
    "never-active"
  );
});

it("uses presence before the legacy inactivity flag", () => {
  expect(getMinionActivityStatus({ presence_status: "online", is_not_active: true })).toBe(
    "active"
  );
  expect(getMinionActivityStatus({ presence_status: "offline", is_not_active: false })).toBe(
    "inactive"
  );
  expect(getMinionActivityStatus({ presence_status: "unknown", is_not_active: true })).toBe(
    "unknown"
  );
});

it("uses the inactivity flag when presence is missing", () => {
  expect(getMinionActivityStatus({ is_not_active: true })).toBe("inactive");
  expect(getMinionActivityStatus({ is_not_active: false })).toBe("active");
});
