import type {
  CollectionTreeNodeSchema,
  MinionPolicyGroupSchema,
} from "@saltbox/saltbox-core-api-client-next";
import { createLoader } from "@saltbox/saltbox-frontend-common";
import { makeAutoObservable } from "mobx";

import { fetchMinionCollectionsTree } from "../api/fetch-minion-collections-tree";
import { fetchMinionPolicies } from "../api/fetch-minion-policies";
import { buildPolicyCountByCollectionId } from "../helpers/policy-counts";

export class MinionPoliciesStore {
  groups: MinionPolicyGroupSchema[] = [];
  treeNodes: CollectionTreeNodeSchema[] = [];

  private loadedPoliciesMinionInnerId: string | undefined;
  private loadedTreeMinionInnerId: string | undefined;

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
    },
  });

  readonly treeLoad = createLoader({
    run: fetchMinionCollectionsTree,
    onSuccess: (nodes) => {
      this.treeNodes = nodes ?? [];
    },
  });

  constructor() {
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

  ensureLoaded(minionInnerId: string): void {
    const isSamePoliciesMinion = this.loadedPoliciesMinionInnerId === minionInnerId;
    const isPoliciesBusy = this.policiesLoad.isLoading || this.policiesLoad.status === "success";

    if (!(isSamePoliciesMinion && isPoliciesBusy)) {
      this.reloadPolicies(minionInnerId);
    }

    this.ensureTreeLoaded(minionInnerId);
  }

  reloadIfLoaded(minionInnerId: string): void {
    if (this.loadedPoliciesMinionInnerId !== minionInnerId) {
      return;
    }

    this.reload(minionInnerId);
  }

  reload(minionInnerId: string): void {
    this.reloadPolicies(minionInnerId);
    this.reloadTree(minionInnerId);
  }

  refreshLoadedPolicies(): void {
    if (this.loadedPoliciesMinionInnerId && !this.policiesLoad.isLoading) {
      this.reloadPolicies(this.loadedPoliciesMinionInnerId);
    }
  }

  private reloadPolicies(minionInnerId: string): void {
    const isSameMinion = this.loadedPoliciesMinionInnerId === minionInnerId;
    this.loadedPoliciesMinionInnerId = minionInnerId;

    if (!isSameMinion) {
      this.closePolicy();
      this.groups = [];
      this.policiesLoad.resetInitial();
    }

    this.policiesLoad.run(minionInnerId).catch(() => undefined);
  }

  private ensureTreeLoaded(minionInnerId: string): void {
    const isSameMinion = this.loadedTreeMinionInnerId === minionInnerId;
    const isTreeBusy = this.treeLoad.isLoading || this.treeLoad.status === "success";

    if (isSameMinion && isTreeBusy) {
      return;
    }

    this.reloadTree(minionInnerId);
  }

  private reloadTree(minionInnerId: string): void {
    const isSameMinion = this.loadedTreeMinionInnerId === minionInnerId;
    this.loadedTreeMinionInnerId = minionInnerId;

    if (!isSameMinion) {
      this.treeNodes = [];
      this.treeLoad.resetInitial();
    }

    this.treeLoad.run(minionInnerId).catch(() => undefined);
  }
}
