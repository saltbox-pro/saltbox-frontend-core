import { type AppError, createLoader, type MutationResult } from "@saltbox/saltbox-frontend-common";
import { makeAutoObservable, observable } from "mobx";

import { apiCoreStore } from "saltbox-core/store";

import {
  buildPlacementRequest,
  indexPolicies,
  insertionIndex,
  samePlacement,
  weightOf,
  type PolicyRow,
  type PolicyTree,
  type PlacementDraft,
} from "../helpers/placement";

export type PolicyCreationOutcome =
  | { kind: "changed" }
  | { kind: "failed"; error: AppError }
  | { kind: "created"; id: string; verified: boolean };

export class PolicyPlacementStore {
  tree?: PolicyTree;
  previousGroup?: { parentId: string; rows: PolicyRow[] };
  saved?: { id: string; preview: PolicyTree; parentId: string; index: number; weight: number };
  private startedLoads = 0;
  private appliedLoad = 0;

  /** С `parentId` новый снимок сравнивается с прежней группой этого родителя. */
  readonly loader = createLoader({
    run: async (_parentId?: string) => {
      const load = ++this.startedLoads;
      const rows = await apiCoreStore.minionCollectionsApi?.minionCollectionPoliciesList({
        slug: this.slug,
      });
      if (!rows) throw new Error("Collection API is not available");
      return { load, tree: indexPolicies(rows) };
    },
    onSuccess: ({ load, tree }, parentId) => {
      const previous = this.tree;
      this.tree = tree;
      this.appliedLoad = load;
      this.previousGroup = undefined;
      if (!previous || parentId === undefined) return;
      if (parentId && !tree.byId.has(parentId)) return;
      // При повторе GET вес в форме уже может отличаться от подтверждённого.
      this.previousGroup = { parentId, rows: previous.groups.get(parentId) ?? [] };
    },
  });

  constructor(readonly slug: string) {
    makeAutoObservable<this, "startedLoads" | "appliedLoad">(this, {
      tree: observable.ref,
      previousGroup: observable.ref,
      saved: observable.ref,
      loader: false,
      startedLoads: false,
      appliedLoad: false,
    });
  }

  siblings(parentId: string) {
    return this.tree?.groups.get(parentId) ?? [];
  }

  hasPositionChanged(parentId: string, weight: number) {
    return (
      this.previousGroup?.parentId === parentId &&
      !samePlacement(this.previousGroup.rows, this.siblings(parentId), weight)
    );
  }

  get ready() {
    return this.loader.status === "success" && !!this.tree;
  }

  async check(draft: PlacementDraft) {
    const { weight } = buildPlacementRequest(draft);
    // Loader вызывает run синхронно, поэтому номер этой проверки известен заранее.
    const load = this.startedLoads + 1;
    await this.loader.run(draft.parent_id);
    // Разрешение на запись даёт только ответ именно этой проверки.
    return (
      this.ready &&
      this.appliedLoad === load &&
      (!draft.parent_id || !!this.tree?.byId.has(draft.parent_id)) &&
      !this.hasPositionChanged(draft.parent_id, weight)
    );
  }

  async create(
    draft: PlacementDraft,
    write: () => Promise<MutationResult<string>>
  ): Promise<PolicyCreationOutcome> {
    if (!(await this.check(draft))) return { kind: "changed" };
    const result = await write();
    if (result.ok === false) {
      // Ошибку валидации показываем вместе с актуальной группой.
      if (result.error.status === 422) await this.loader.run(draft.parent_id);
      return { kind: "failed", error: result.error };
    }
    const verified = await this.verifyCreated(result.data, draft);
    return { kind: "created", id: result.data, verified };
  }

  async verifyCreated(id: string, draft: PlacementDraft) {
    const preview = this.tree;
    if (!preview) throw new Error("Missing policy preview");
    const { weight } = buildPlacementRequest(draft);
    this.saved = {
      id,
      preview,
      parentId: draft.parent_id,
      index: insertionIndex(this.siblings(draft.parent_id), weight),
      weight,
    };
    await this.loader.run();
    return this.matchesPreview;
  }

  get createdPolicy() {
    return this.saved && this.ready ? this.tree?.byId.get(this.saved.id) : undefined;
  }

  get matchesPreview() {
    const row = this.createdPolicy;
    if (!row || !this.saved) return false;
    const { parentId, index, weight, preview } = this.saved;
    const group = this.siblings(parentId);
    return (
      group[index]?.id === row.id &&
      weightOf(row) === weight &&
      samePlacement(
        preview.groups.get(parentId) ?? [],
        group.filter((item) => item.id !== row.id),
        weight
      )
    );
  }
}
