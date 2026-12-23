function isIntegerText(value: string) {
  return /^[+-]?\d+$/.test(value);
}

export function parseInteger(value: string) {
  if (!isIntegerText(value)) return undefined;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : undefined;
}

export function integerErrorKey(value: string | number) {
  return isIntegerText(String(value))
    ? "task-settings.out-of-range"
    : "task-settings.invalid-integer";
}
