import type {
  CollectionTreeNodeSchema,
  MinionPolicyGroupSchema,
} from "@saltbox/saltbox-core-api-client";
import { createLoader } from "@saltbox/saltbox-frontend-common";
import { makeAutoObservable } from "mobx";

import { fetchMinionCollectionsTree } from "../api/fetch-minion-collections-tree";
import { fetchMinionPolicies } from "../api/fetch-minion-policies";
import { buildPolicyCountByCollectionId } from "../helpers/policy-counts";

export class MinionPoliciesStore {
  groups: MinionPolicyGroupSchema[] = [];
  treeNodes: CollectionTreeNodeSchema[] = [];

  private selectedAssignmentId: string | null = null;

  get selectedPolicy() {
    if (!this.selectedAssignmentId) return undefined;
    for (const group of this.groups) {
      const match = group.policies?.find((item) => item.id === this.selectedAssignmentId);
      if (match) return match;
    }
    return undefined;
  }

  openPolicy = (assignmentId: string) => {
    this.selectedAssignmentId = assignmentId;
  };

  closePolicy = () => {
    this.selectedAssignmentId = null;
  };

  readonly policiesLoad = createLoader({
    run: fetchMinionPolicies,
    onSuccess: (groups) => {
      this.groups = groups ?? [];
      if (this.selectedAssignmentId && !this.selectedPolicy) this.closePolicy();
    },
  });

  readonly treeLoad = createLoader({
    run: fetchMinionCollectionsTree,
    onSuccess: (nodes) => {
      this.treeNodes = nodes ?? [];
    },
  });

  constructor(private readonly minionId: string) {
    makeAutoObservable(this, {
      policiesLoad: false,
      treeLoad: false,
    });
  }

  get policyCountByCollectionId(): Record<string, number> {
    return buildPolicyCountByCollectionId(this.groups);
  }

  get policiesTotal(): number {
    return this.groups.reduce((sum, group) => sum + (group.policies?.length ?? 0), 0);
  }

  ensurePoliciesLoaded(): void {
    if (this.policiesLoad.status === "idle" || this.policiesLoad.status === "error") {
      this.policiesLoad.run(this.minionId);
    }
  }

  ensureLoaded(): void {
    this.ensurePoliciesLoaded();
    if (this.treeLoad.status === "idle" || this.treeLoad.status === "error") {
      this.treeLoad.run(this.minionId);
    }
  }

  reload = () => {
    this.policiesLoad.run(this.minionId);
    this.treeLoad.run(this.minionId);
  };

  onMinionDataRefreshed(section: string): void {
    // Supersede pre-event requests and defer hidden resources until their next use.
    if (section === "policies") {
      this.reload();
      return;
    }
    this.treeLoad.resetInitial();
    if (section === "dashboard") this.policiesLoad.run(this.minionId);
    else this.policiesLoad.resetInitial();
  }
}
