import type { PolicyModel, PolicySafeUpdateSchema } from "@saltbox/saltbox-core-api-client";
import { normalizeApiError, type AppError } from "@saltbox/saltbox-frontend-common";
import isEqual from "lodash-es/isEqual";
import { makeAutoObservable, observable, runInAction } from "mobx";

import {
  PolicyPlacementStore,
  conditionForParent,
  excludedParents,
  movePolicy,
  positionOf,
  weightOf,
} from "saltbox-core/features/policy-placement";
import { isPolicyWriting, reservePolicyWrite } from "saltbox-core/shared/execution";
import { isMutationOutcomeUnknown } from "saltbox-core/shared/helpers/is-mutation-outcome-unknown";
import { apiCoreStore, type TaskStore } from "saltbox-core/store";

import {
  initialDraft,
  migrationOf,
  reconcile,
  resolved,
  valid,
  values,
  type Draft,
} from "../helpers/policy-edit";
import { activeError, type Rejection } from "../helpers/rejection";

import { readPlacement, readPolicy } from "./read-policy";
import { baseline, pending, remainingDrafts, type Position } from "./sessions";

const PATCH_TIMEOUT_MS = 30_000;

type Operation =
  | "idle"
  | "reading"
  | "checkingSave"
  | "writing"
  | "unknown"
  | "checkingOutcome"
  | "checkingPlacement";

type PendingWrite = { patch: PolicySafeUpdateSchema; expected?: Position; invalidParent: boolean };

export class PolicyEditor {
  placement: PolicyPlacementStore;
  base?: PolicyModel;
  draft?: Draft;
  editing = false;
  private operation: Operation = "idle";
  explicit = false;
  readError?: { source: "policy" | "tree"; error: AppError };
  private accessError?: AppError;
  private rejection?: Rejection;
  private release?: () => void;
  private attached = true;
  inconsistent = false;
  conflicts: ReturnType<typeof reconcile>["conflicts"] = [];
  notice: "moved" | "unverified" | "" = "";
  warnings: ("changed" | "migrationChanged")[] = [];
  revision = 0;
  private sequence = 0;
  private expected?: Position;

  constructor(
    readonly initialPolicy: PolicyModel,
    private taskStore: TaskStore,
    private report: (key: string, success: boolean) => void
  ) {
    this.placement = new PolicyPlacementStore(initialPolicy.target_collection.slug);
    makeAutoObservable<
      this,
      "taskStore" | "report" | "sequence" | "accessError" | "rejection" | "release"
    >(
      this,
      {
        initialPolicy: false,
        taskStore: false,
        report: false,
        sequence: false,
        base: observable.ref,
        draft: observable.ref,
        placement: observable.ref,
        readError: observable.ref,
        accessError: observable.ref,
        rejection: observable.ref,
        release: false,
      },
      { autoBind: true }
    );
  }

  get id() {
    return this.initialPolicy.id;
  }
  get slug() {
    return this.initialPolicy.target_collection.slug;
  }

  static open(
    policy: PolicyModel,
    store: TaskStore,
    report: (key: string, success: boolean) => void
  ) {
    const active = pending.get(policy.id);
    if (active instanceof PolicyEditor) {
      active.attached = true;
      active.taskStore = store;
      active.report = report;
      return active;
    }
    const editor = new PolicyEditor(policy, store, report);
    const saved = active ?? remainingDrafts.get(store);
    if (saved?.base.id === policy.id) {
      editor.base = { ...policy, ...saved.base };
      editor.draft = saved.draft;
      editor.explicit = saved.explicit;
      if (active) {
        editor.release = active.release;
        editor.operation = "unknown";
      }
    }
    editor.check();
    return editor;
  }

  private submitted() {
    return { base: baseline(this.base), draft: this.draft, explicit: this.explicit };
  }

  get writeError() {
    return this.accessError ?? activeError(this.rejection, this.draft, this.changes?.patch);
  }

  get readIssue() {
    if (this.unknown) return "policy-edit.unknown";
    if (this.notice === "unverified") return "policy-edit.unverified";
    if (this.readError?.error.status === 403) return "policy-edit.denied";
    if (this.readError?.source === "tree") return "policy-placement.load-error";
    if (this.readError?.error.status === 404) return "policy-edit.missing";
    if (this.readError) return "policy-edit.read";
    if (this.inconsistent) return "policy-edit.inconsistent";
  }

  get moved() {
    return this.notice === "moved";
  }
  get checking() {
    return (
      this.operation === "reading" ||
      this.operation === "checkingSave" ||
      this.operation === "checkingOutcome" ||
      this.verifying
    );
  }
  get verifying() {
    return this.operation === "checkingPlacement";
  }
  get writing() {
    return this.operation === "writing";
  }
  get unknown() {
    return this.operation === "unknown" || this.operation === "checkingOutcome";
  }
  get locked() {
    return this.writing || this.unknown;
  }
  get changes() {
    return this.draft && this.base
      ? reconcile(this.base, this.draft, this.base, this.explicit)
      : undefined;
  }
  get dirty() {
    return !!this.draft && (!valid(this.draft) || !!Object.keys(this.changes.patch).length);
  }
  allowed(parent: string) {
    const tree = this.placement.tree;
    return !parent || (!!tree?.byId.has(parent) && !excludedParents(tree, this.id).has(parent));
  }
  get canSave() {
    return (
      this.editing &&
      this.operation === "idle" &&
      !this.accessError &&
      this.writeError?.status !== 422 &&
      !isPolicyWriting(this.id) &&
      !this.inconsistent &&
      !this.readError &&
      this.placement.ready &&
      this.dirty &&
      valid(this.draft) &&
      this.allowed(this.draft.parent_id)
    );
  }
  change(draft: Draft, decision = false) {
    if (!this.editing || !this.draft || this.locked) return;
    this.cancelPendingCheck();
    if (draft.parent_id !== this.draft.parent_id) {
      draft = {
        ...draft,
        condition: conditionForParent(draft.parent_id, draft.condition),
      };
    }
    const pairChanged =
      draft.parent_id !== this.draft.parent_id || draft.condition !== this.draft.condition;
    const placementChanged = pairChanged || draft.weight !== this.draft.weight;
    this.explicit = decision || (this.explicit && !pairChanged);
    this.draft = draft;
    if (this.rejection?.error.status !== 422) this.rejection = undefined;
    if (this.conflicts.length) {
      const current = values(draft);
      this.conflicts = this.conflicts.filter(({ key, mine }) => isEqual(current[key], mine));
    }
    this.warnings = this.warnings.filter((warning) =>
      warning === "changed" ? !placementChanged : !pairChanged && !decision
    );
  }
  cancelPendingCheck() {
    if (this.operation === "checkingSave") this.cancelCheck();
  }
  private cancelCheck() {
    if (this.locked) return;
    this.sequence++;
    this.operation = "idle";
  }
  close() {
    this.attached = false;
    this.cancelCheck();
    this.editing = false;
  }
  discard() {
    if (this.locked) return;
    this.cancelPendingCheck();
    this.resetDraft();
  }
  private resetDraft() {
    remainingDrafts.delete(this.taskStore);
    this.editing = false;
    this.draft = undefined;
    this.explicit = false;
    this.rejection = undefined;
    this.conflicts = [];
    this.warnings = [];
  }
  edit() {
    if (this.editing || this.verifying || this.writing) return;
    this.editing = true;
    if (this.unknown) {
      this.check();
      return;
    }
    this.expected = undefined;
    this.notice = "";
    if (this.base && !this.draft) this.draft = initialDraft(this.base);
  }

  private async verifyPlacement() {
    const seq = ++this.sequence;
    this.operation = "checkingPlacement";
    const placement = await readPlacement(this.slug);
    if (seq !== this.sequence) return;
    runInAction(() => {
      this.operation = "idle";
      this.placement = placement;
      const row = placement.tree?.byId.get(this.id);
      this.inconsistent = !row;
      if (!row) {
        this.notice = "unverified";
        return;
      }
      this.base = {
        ...this.base,
        weight: weightOf(row),
        parent_id: row.parent_id ?? null,
        condition: row.condition ?? null,
      };
      this.notice = isEqual(this.expected, positionOf(placement.tree, this.id)) ? "" : "moved";
      this.expected = undefined;
    });
  }

  private unlock() {
    pending.delete(this.id);
    this.release?.();
    this.release = undefined;
    this.operation = "idle";
  }

  private finish(policy: PolicyModel, notice: string) {
    this.unlock();
    this.resetDraft();
    this.base = policy;
    this.notice = "";
    this.report(notice, notice !== "unresolved");
    if (this.attached && this.expected) this.verifyPlacement();
  }
  async check(save = false) {
    if (
      this.checking ||
      this.writing ||
      (!this.attached && !this.unknown) ||
      (save && !this.canSave)
    )
      return;
    if (!save && this.notice === "unverified") return this.verifyPlacement();
    const seq = ++this.sequence;
    if (this.unknown) {
      this.operation = "checkingOutcome";
      pending.set(this.id, this);
    } else this.operation = save ? "checkingSave" : "reading";
    try {
      const snapshot = await readPolicy(
        this.id,
        this.slug,
        () => seq === this.sequence,
        this.showInitialCard
      );
      if (!snapshot || seq !== this.sequence) return;
      const { policy, placement, consistent } = snapshot;
      if (!consistent) {
        runInAction(() => {
          const error = placement.loader.error;
          this.readError = error && { source: "tree", error };
          this.inconsistent = true;
          if (!this.placement.ready) this.placement = placement;
        });
        return;
      }
      const patch = runInAction(() => {
        this.taskStore.updateTasks([policy]);
        const update = this.applySnapshot(policy, placement);
        if (save && update) return this.prepareWrite(update);
      });
      if (patch) await this.write(patch);
    } catch (error) {
      const failure = await normalizeApiError(error);
      if (seq === this.sequence)
        runInAction(() => {
          this.readError = { source: "policy", error: failure };
          const transient = failure.status === 0 || failure.status === 408 || failure.status >= 500;
          if (transient) this.showInitialCard(this.initialPolicy);
        });
    } finally {
      if (seq === this.sequence)
        runInAction(() => {
          if (this.unknown) {
            pending.set(this.id, { ...this.submitted(), release: this.release });
            this.operation = "unknown";
          } else if (this.checking) this.operation = "idle";
        });
    }
  }

  private showInitialCard(policy: PolicyModel) {
    if (this.base) return;
    this.base = policy;
    if (this.editing) this.draft = initialDraft(policy);
    this.revision++;
  }

  private applySnapshot(policy: PolicyModel, placement: PolicyPlacementStore): PendingWrite | void {
    this.readError = undefined;
    this.inconsistent = false;
    this.notice = "";
    if (!this.editing && !this.draft) {
      this.base = policy;
      this.placement = placement;
      return;
    }
    const base = this.base ?? policy;
    const draft = this.draft ?? initialDraft(policy);
    const result = reconcile(base, draft, policy, this.explicit);
    const recovering = this.unknown;
    const restored = this.operation === "reading" && remainingDrafts.has(this.taskStore);
    const remaining = recovering || restored;
    const changedTree = remaining
      ? result.differences.some(({ key }) => key === "weight" || key === "parent_id")
      : result.changedTree;
    const previous =
      changedTree && positionOf(movePolicyIfReady(this.placement, this.id, draft), this.id);
    const next = changedTree
      ? positionOf(movePolicyIfReady(placement, this.id, result.draft), this.id)
      : positionOf(placement.tree, this.id);
    this.placement = placement;
    if (recovering && result.outcome === "present") return this.finish(policy, "present");
    if (recovering) this.unlock();
    if (restored && result.outcome === "present" && !this.editing) {
      this.base = policy;
      return this.resetDraft();
    }
    if (this.editing) remainingDrafts.delete(this.taskStore);
    this.warnings = [];
    this.base = policy;
    const invalidParent = changedTree && !this.allowed(draft.parent_id);
    this.draft = invalidParent
      ? { ...result.draft, parent_id: draft.parent_id, condition: draft.condition }
      : result.draft;
    this.revision++;
    this.conflicts = remaining ? result.differences : result.conflicts;
    const migrationChanged = !isEqual(migrationOf(base), migrationOf(policy));
    if (migrationChanged) this.explicit = false;
    else if (recovering && result.deciding) this.explicit = true;
    if (remaining && !this.editing) {
      const saved = this.submitted();
      if (invalidParent) {
        saved.base.parent_id = base.parent_id;
        saved.base.condition = base.condition;
      }
      remainingDrafts.set(this.taskStore, saved);
    }
    if (recovering) this.report(result.outcome === "partial" ? "partial" : "failed", false);
    if (
      changedTree &&
      !invalidParent &&
      (this.operation === "checkingSave" || recovering || this.dirty)
    ) {
      if (previous && next && !isEqual({ ...previous, weight: next.weight }, next))
        this.warnings.push("changed");
      if (migrationChanged) this.warnings.push("migrationChanged");
    }
    return { patch: result.patch, expected: next, invalidParent };
  }

  private prepareWrite({ patch, expected, invalidParent }: PendingWrite) {
    if (!Object.keys(patch).length && !this.conflicts.length)
      return this.finish(this.base, "present");
    if (
      invalidParent ||
      this.warnings.length ||
      this.conflicts.length ||
      this.writeError?.status === 422 ||
      !valid(this.draft)
    )
      return;

    this.release = reservePolicyWrite(this.id);
    if (!this.release) return;
    this.rejection = undefined;
    this.expected = expected;
    pending.set(this.id, this);
    this.operation = "writing";
    return patch;
  }

  private async write(patch: PolicySafeUpdateSchema) {
    try {
      const policy = await apiCoreStore.policiesApi.policyUpdate(
        { pid: this.id, PolicySafeUpdateSchema: patch },
        { signal: AbortSignal.timeout(PATCH_TIMEOUT_MS) }
      );
      runInAction(() => {
        this.taskStore.updateTasks([policy]);
        this.finish(policy, this.changes.deciding && !resolved(policy) ? "unresolved" : "saved");
      });
    } catch (error) {
      const failure = await normalizeApiError(error);
      runInAction(() => {
        this.expected = undefined;
        if (isMutationOutcomeUnknown(failure) || failure.status === 408) {
          this.operation = "unknown";
          return;
        }
        this.unlock();
        if (!this.editing) {
          this.resetDraft();
          this.report("failed", false);
        }
        if ([401, 403, 404].includes(failure.status)) {
          this.accessError = failure;
        } else if (this.draft) {
          this.rejection = { error: failure, submitted: this.draft, patch };
        }
      });
      if (this.unknown || (this.attached && (failure.status === 422 || !this.editing)))
        await this.check();
      if (this.unknown) this.report("unknown", false);
    }
  }
}

function movePolicyIfReady(store: PolicyPlacementStore, id: string, draft: Draft) {
  return store.tree && movePolicy(store.tree, id, draft);
}
