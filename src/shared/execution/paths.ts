import { ExecutionKind } from "./types";

export function buildExecutionPagePath(
  kind: ExecutionKind,
  id: string,
  collectionSlug?: string
): string {
  if (collectionSlug) {
    const collectionSegment = kind === ExecutionKind.Policy ? "policies" : "tasks";
    return `/core/minions/${collectionSlug}/${collectionSegment}/${id}`;
  }

  return kind === ExecutionKind.Policy ? `/core/policy/${id}` : `/core/task/${id}`;
}
