import {
  type MinionPolicyGroupSchema,
  PolicyMinionStatusCode,
} from "@saltbox/saltbox-core-api-client-next";

const windowSize = 5;
const rowsAbove = Math.floor(windowSize / 2);

export function getPolicyWindow(groups: MinionPolicyGroupSchema[]) {
  // Core уже упорядочил коллекции и политики с учётом веса и зависимостей.
  const ordered = groups.flatMap(({ target_collection, policies }) =>
    (policies ?? []).map((policy) => ({ policy, collection: target_collection }))
  );
  const currentIndex = ordered.findIndex(
    ({ policy }) => policy.status === PolicyMinionStatusCode.InWork
  );
  const current = currentIndex < 0 ? null : ordered[currentIndex];
  const earlier: typeof ordered = [];
  const waiting: typeof ordered = [];
  ordered.forEach((item, index) => {
    if (index === currentIndex) return;
    const { status } = item.policy;
    const resolved =
      status === PolicyMinionStatusCode.Success ||
      status === PolicyMinionStatusCode.Failed ||
      status === PolicyMinionStatusCode.Unreachable;
    if (resolved || index < currentIndex) {
      earlier.push(item);
    } else {
      waiting.push(item);
    }
  });
  earlier.sort(
    (a, b) =>
      (Date.parse(a.policy.finished_dt ?? "") || 0) - (Date.parse(b.policy.finished_dt ?? "") || 0)
  );

  const available = windowSize - (current ? 1 : 0);
  const previousCount = Math.max(rowsAbove, available - waiting.length);
  const previous = earlier.slice(-previousCount);
  const upcoming = waiting.slice(0, available - previous.length);
  return { previous, current, upcoming };
}

export type PolicyWindowItem = ReturnType<typeof getPolicyWindow>["previous"][number];
