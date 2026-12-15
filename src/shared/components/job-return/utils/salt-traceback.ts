const TRACEBACK_MARKER = "Traceback (most recent call last):";
const CHAIN_SEPARATORS = [
  "During handling of the above exception, another exception occurred:",
  "The above exception was the direct cause of the following exception:",
];
const EXCEPTION_LINE = /^(?:\w+\.)*[A-Za-z_]\w*(?::|$)/;

export const hasSaltTraceback = (value: unknown): value is string =>
  typeof value === "string" && value.includes(TRACEBACK_MARKER);

export const getTracebackSummary = (text: string): string => {
  // Command output may contain a separate chain of Python exceptions.
  const start = text.indexOf(TRACEBACK_MARKER);
  if (start === -1) return text.trim().slice(0, 180);
  const [traceback] = text.slice(start).split(/^[ \t]*std(?:err|out)[ \t]*:/im, 1);
  const chainStart = Math.max(
    ...CHAIN_SEPARATORS.map((separator) => traceback.lastIndexOf(separator))
  );
  const marker = traceback.indexOf(TRACEBACK_MARKER, chainStart);
  if (marker === -1) return text.trim().slice(0, 180);

  const block = traceback.slice(marker + TRACEBACK_MARKER.length);
  for (const line of block.split(/\r?\n/)) {
    if (EXCEPTION_LINE.test(line.trimEnd())) return line.trim();
  }

  return text.trim().slice(0, 180);
};

export const getJobTracebackSummary = (data: unknown): string | null => {
  const text =
    Array.isArray(data) && data.every((line) => typeof line === "string") ? data.join("\n") : data;

  return hasSaltTraceback(text) ? getTracebackSummary(text) : null;
};
