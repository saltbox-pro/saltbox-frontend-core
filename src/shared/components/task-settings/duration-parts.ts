import { convertDurationUnitToSeconds } from "@saltbox/saltbox-frontend-common";

import type { DurationFieldUnit } from "saltbox-core/shared/utils/job-modal-utils";

export type TaskDurationParts<T = number> = {
  value: T | null;
  unit: DurationFieldUnit;
};

export function durationInSeconds(value: number | null) {
  return { value, unit: "seconds" as const };
}

export const durationPartsToSeconds = (
  parts: TaskDurationParts | undefined
): number | undefined => {
  if (parts == null || parts.value == null || !Number.isFinite(parts.value) || parts.value < 0) {
    return undefined;
  }
  return convertDurationUnitToSeconds(parts.value, parts.unit);
};

export type RetryDelayDraft = TaskDurationParts<number | string>;

export function delayForInput(text = "") {
  const decimal = text.replace(",", ".");
  if (!/^(?:[0-9]+|[0-9]*\.[0-9]+)$/.test(decimal)) return "";
  const [whole, fraction = ""] = decimal.split(".");
  return [whole.replace(/^0+/, "") || "0", fraction.replace(/0+$/, "")].filter(Boolean).join(".");
}

export function parseRetryDelay(parts: RetryDelayDraft | undefined) {
  const text = delayForInput(String(parts?.value ?? ""));
  if (!text) return undefined;
  const [whole, fraction = ""] = text.split(".");
  const factor = convertDurationUnitToSeconds(1, parts.unit);
  const numerator = Number(fraction) * factor;
  const scale = 10 ** fraction.length;
  if (!Number.isSafeInteger(numerator) || numerator % scale !== 0) return undefined;
  const seconds = Number(whole) * factor + numerator / scale;
  const value = Number(text);
  if (!Number.isSafeInteger(seconds) || convertDurationUnitToSeconds(value, parts.unit) !== seconds)
    return undefined;
  return { value, unit: parts.unit, seconds };
}

export function retryDelaySeconds(parts: RetryDelayDraft | undefined) {
  return parseRetryDelay(parts)?.seconds;
}
