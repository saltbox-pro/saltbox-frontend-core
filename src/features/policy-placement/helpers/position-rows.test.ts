import { buildPositionRows, DRAFT_ROW_ID } from "./position-rows";

const siblings = Array.from({ length: 10 }, (_, i) => ({
  id: String(i),
  created: "",
  modified: "",
  weight: i,
}));
const summary = (rows: ReturnType<typeof buildPositionRows>) =>
  rows.map((row) =>
    row.hidden ? `${row.hidden.direction}${row.hidden.count}` : `${row.id}:${row.position}`
  );

it("centers five rows on the draft and counts the hidden siblings on both sides", () => {
  const rows = buildPositionRows({
    siblings,
    index: 5,
    firstPosition: 3,
    withDraft: true,
    compact: true,
  });
  expect(summary(rows)).toEqual(["↑3", "3:6", "4:7", `${DRAFT_ROW_ID}:8`, "5:9", "6:10", "↓3"]);
});

it("clamps the window at both ends of the group", () => {
  const first = buildPositionRows({
    siblings,
    index: 0,
    firstPosition: 1,
    withDraft: true,
    compact: true,
  });
  expect(summary(first)).toEqual([`${DRAFT_ROW_ID}:1`, "0:2", "1:3", "2:4", "3:5", "↓6"]);
  const last = buildPositionRows({
    siblings,
    index: 10,
    firstPosition: 1,
    withDraft: true,
    compact: true,
  });
  expect(summary(last)).toEqual(["↑6", "6:7", "7:8", "8:9", "9:10", `${DRAFT_ROW_ID}:11`]);
});

it("shows the whole saved group without a draft row", () => {
  const rows = buildPositionRows({
    siblings,
    index: 4,
    firstPosition: 2,
    withDraft: false,
    compact: false,
  });
  expect(rows).toHaveLength(10);
  expect(rows[4]).toMatchObject({ id: "4", position: 6 });
});
