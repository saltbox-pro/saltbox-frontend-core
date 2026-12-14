import type {
  MinionPolicyGroupSchema,
  PolicyMinionForPolicySchema,
  PolicyRequirementResultType,
} from "@saltbox/saltbox-core-api-client-next";

import { buildPolicyTree, type PolicyTreeNode } from "./build-policy-tree";

export type MinionPolicyTableRow = {
  id: string;
  collectionId: string;
  collectionSlug: string;
  collectionTitle: string;
  policy: PolicyMinionForPolicySchema;
  condition: PolicyRequirementResultType | null;
  children?: MinionPolicyTableRow[];
};

function mapTreeNode(
  node: PolicyTreeNode,
  collection: {
    id: string;
    slug: string;
    title: string;
  }
): MinionPolicyTableRow {
  const children = node.children.map((child) => mapTreeNode(child, collection));

  return {
    id: node.policy.id,
    collectionId: collection.id,
    collectionSlug: collection.slug,
    collectionTitle: collection.title,
    policy: node.policy,
    condition: node.condition,
    children: children.length > 0 ? children : undefined,
  };
}

export function buildPolicyTableRows(groups: MinionPolicyGroupSchema[]): MinionPolicyTableRow[] {
  const rows: MinionPolicyTableRow[] = [];

  for (const group of groups) {
    const collection = {
      id: group.target_collection.id,
      slug: group.target_collection.slug,
      title: group.target_collection.title,
    };

    for (const node of buildPolicyTree(group.policies ?? [])) {
      rows.push(mapTreeNode(node, collection));
    }
  }

  return rows;
}
