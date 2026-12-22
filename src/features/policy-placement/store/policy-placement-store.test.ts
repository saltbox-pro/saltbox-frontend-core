import { PolicyCondition, type PolicyForCollectionSchema } from "@saltbox/saltbox-core-api-client";
import type { AppError, MutationResult } from "@saltbox/saltbox-frontend-common";

import { apiCoreStore } from "saltbox-core/store";

import { defaultPlacement } from "../helpers/placement";

import { PolicyPlacementStore } from "./policy-placement-store";

jest.mock("saltbox-core/store", () => ({
  apiCoreStore: { minionCollectionsApi: { minionCollectionPoliciesList: jest.fn() } },
}));

const list = jest.mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList);
const childDraft = { ...defaultPlacement, parent_id: "P", condition: PolicyCondition.Any };
const root = { id: "R", weight: 20, created: "", modified: "" };
const parent = { ...root, id: "P" };
const child = { ...root, id: "C", parent_id: "P" };
const moved = { ...parent, parent_id: "R", weight: 30 };
const created = { ...root, id: "new", weight: 1000 };

it("checks just the selected group across a parent move, then detects a missing parent", async () => {
  const store = new PolicyPlacementStore("K");
  list
    .mockResolvedValueOnce([root, parent, child])
    .mockResolvedValueOnce([root, moved, child])
    .mockResolvedValueOnce([root]);
  await store.loader.run();
  expect(await store.check(childDraft)).toBe(true);
  expect(await store.check(childDraft)).toBe(false);
  expect(list).toHaveBeenLastCalledWith({ slug: "K" });
});

it("keeps the previous snapshot on failure and compares again after retry", async () => {
  const store = new PolicyPlacementStore("K");
  store.loader.bind();
  list
    .mockResolvedValueOnce([root])
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValueOnce([root, parent])
    .mockResolvedValueOnce([parent])
    .mockResolvedValueOnce([parent]);
  await store.loader.run();
  expect(await store.check(defaultPlacement)).toBe(false);
  expect(store.ready).toBe(false);
  expect(store.siblings("")).toEqual([root]);
  await store.loader.run(defaultPlacement.parent_id);
  expect(store.hasPositionChanged("", 1000)).toBe(true);
  expect(await store.check(defaultPlacement)).toBe(false);
  expect(await store.check(defaultPlacement)).toBe(true);
  store.loader.unbind();
});

it("ignores a late response from a closed session and cannot authorize creation", async () => {
  const store = new PolicyPlacementStore("K");
  let resolve: (rows: PolicyForCollectionSchema[]) => void;
  list.mockResolvedValueOnce([root]).mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    })
  );
  await store.loader.run();
  const pending = store.check(defaultPlacement);
  store.loader.resetInitial();
  list.mockResolvedValueOnce([parent]);
  await store.loader.run();
  resolve([root]);
  expect(await pending).toBe(false);
  expect(store.ready).toBe(true);
  expect(store.siblings("")).toEqual([parent]);
});

it("checks the returned ID, actual order and siblings after writing", async () => {
  const store = new PolicyPlacementStore("K");
  list
    .mockResolvedValueOnce([root])
    .mockResolvedValueOnce([root, parent, created])
    .mockResolvedValueOnce([root])
    .mockResolvedValueOnce([root, created]);
  await store.loader.run();
  expect(await store.verifyCreated(created.id, defaultPlacement)).toBe(false);
  expect(store.createdPolicy).toEqual(created);
  await store.loader.run();
  expect(store.createdPolicy).toBeUndefined();
  await store.loader.run();
  expect(store.matchesPreview).toBe(true);
});

it.each([403, 404, 422])(
  "blocks submission on HTTP %i until the collection reloads",
  async (status) => {
    const store = new PolicyPlacementStore("K");
    store.loader.bind();
    list
      .mockRejectedValueOnce({ name: "ResponseError", response: { status } })
      .mockResolvedValueOnce([]);
    await store.loader.run();
    expect(store.ready).toBe(false);
    expect(store.loader.error?.status).toBe(status);
    expect(store.tree).toBeUndefined();
    await store.loader.run();
    expect(store.ready).toBe(true);
    expect(store.loader.error).toBeNull();
    store.loader.unbind();
  }
);

it("updates collection numbers without reconfirmation when another branch grows", async () => {
  const store = new PolicyPlacementStore("K");
  list
    .mockResolvedValueOnce([root, parent, child])
    .mockResolvedValueOnce([root, parent, { ...child, id: "other", parent_id: "R" }, child]);
  await store.loader.run();
  expect(store.tree?.firstPosition.get("P")).toBe(3);
  expect(await store.check(childDraft)).toBe(true);
  expect(store.tree?.firstPosition.get("P")).toBe(4);
  expect(store.hasPositionChanged("P", 1000)).toBe(false);
});

it("uses the chosen weight and ignores distant changes before and after the write", async () => {
  const store = new PolicyPlacementStore("K");
  const draft = { ...childDraft, weight: "0" };
  const far = { ...child, id: "far", weight: 400 };
  list
    .mockResolvedValueOnce([parent, child, far])
    .mockResolvedValueOnce([parent, child, { ...far, weight: 500 }])
    .mockResolvedValueOnce([parent, { ...created, parent_id: "P", weight: 0 }, child]);
  await store.loader.run();
  expect(await store.check(draft)).toBe(true);
  expect(store.hasPositionChanged("P", 0)).toBe(false);
  expect(await store.verifyCreated(created.id, draft)).toBe(true);
});

it("writes once after a matching check and rereads the group after a validation error", async () => {
  const store = new PolicyPlacementStore("K");
  const error = { status: 422 } as AppError;
  const write = jest
    .fn<Promise<MutationResult<string>>, []>()
    .mockResolvedValueOnce({ ok: false, error })
    .mockResolvedValueOnce({ ok: true, data: created.id });
  list
    .mockResolvedValueOnce([root])
    .mockResolvedValueOnce([root, parent])
    .mockResolvedValueOnce([root, parent])
    .mockResolvedValueOnce([root, parent])
    .mockResolvedValueOnce([root, parent])
    .mockResolvedValueOnce([root, parent, created]);
  await store.loader.run();
  expect(await store.create(defaultPlacement, write)).toEqual({ kind: "changed" });
  expect(write).not.toHaveBeenCalled();
  expect(await store.create(defaultPlacement, write)).toEqual({ kind: "failed", error });
  expect(list).toHaveBeenCalledTimes(4);
  expect(await store.create(defaultPlacement, write)).toEqual({
    kind: "created",
    id: created.id,
    verified: true,
  });
  expect(write).toHaveBeenCalledTimes(2);
});

it("requires confirmation when the next neighbor changes at the same index", async () => {
  const store = new PolicyPlacementStore("K");
  const draft = { ...childDraft, weight: "-1" };
  list
    .mockResolvedValueOnce([parent, child])
    .mockResolvedValueOnce([parent, { ...child, id: "replacement" }]);
  await store.loader.run();
  expect(await store.check(draft)).toBe(false);
  expect(store.hasPositionChanged("P", -1)).toBe(true);
});
