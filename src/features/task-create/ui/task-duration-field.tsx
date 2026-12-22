import {
  DurationField,
  type DurationFieldProps,
} from "saltbox-core/shared/components/duration-field";

import type { TaskDurationParts } from "../type/types";

type TaskDurationFieldProps = Omit<
  DurationFieldProps,
  "value" | "unit" | "onValueChange" | "onUnitChange"
> & {
  value?: TaskDurationParts;
  onChange?: (parts: TaskDurationParts) => void;
};

export function TaskDurationField({
  value = { value: null, unit: "seconds" },
  onChange,
  ...props
}: TaskDurationFieldProps) {
  return (
    <DurationField
      {...props}
      value={value.value}
      unit={value.unit}
      onValueChange={(next) => onChange?.({ ...value, value: next })}
      onUnitChange={(unit) => onChange?.({ ...value, unit })}
    />
  );
}
