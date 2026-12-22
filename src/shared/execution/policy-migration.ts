const conflicts = [
  "multiple_parents",
  "self_reference",
  "missing_parent",
  "other_collection",
  "cycle",
  "invalid_condition",
  "only_failed",
];

export function getPolicyMigration(data?: Record<string, unknown>) {
  const blocked = data?.reason === "incompatible_dependencies";
  const filterRemoved =
    data?.reason === "target_query_removed" || data?.target_query_removed === true;
  if (!blocked && !filterRemoved) return null;

  const conflict =
    typeof data?.conflict_type === "string" && conflicts.includes(data.conflict_type)
      ? data.conflict_type
      : "unknown";
  const requirements: { taskId: string; resultType?: string }[] = [];
  if (blocked && Array.isArray(data?.requirements)) {
    for (const item of data.requirements) {
      if (typeof item?.task_id !== "string") continue;
      requirements.push({
        taskId: item.task_id,
        resultType: typeof item.result_type === "string" ? item.result_type : undefined,
      });
    }
  }
  return { blocked, filterRemoved, conflict, requirements };
}
