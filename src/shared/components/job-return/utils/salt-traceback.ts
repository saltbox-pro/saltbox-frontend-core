const TRACEBACK_MARKER = "Traceback (most recent call last):";
const CHAIN_SEPARATORS = [
  "During handling of the above exception, another exception occurred:",
  "The above exception was the direct cause of the following exception:",
];
const COMMAND_OUTPUT = /^std(?:err|out)\s*:\s*/i;
const EXCEPTION_LINE = /^(?:\w+\.)*[A-Za-z_]\w*(?::|$)/;

export const hasSaltTraceback = (value: unknown): value is string =>
  typeof value === "string" && value.includes(TRACEBACK_MARKER);

export const getTracebackSummary = (text: string): string => {
  const start = text.indexOf(TRACEBACK_MARKER);
  const fallback = text.trim().slice(0, 180);
  if (start === -1) return fallback;

  let summary: string | undefined;
  let lookingForException = true;
  let followsSeparator = false;
  for (const line of text.slice(start + TRACEBACK_MARKER.length).split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const stream = trimmed.match(COMMAND_OUTPUT);
    if (stream) {
      if (lookingForException || trimmed.slice(stream[0].length) === TRACEBACK_MARKER) break;
    } else if (trimmed === TRACEBACK_MARKER) {
      // A standalone traceback in command output may have its own exception chain.
      if (!followsSeparator) break;
      lookingForException = true;
    } else if (lookingForException && EXCEPTION_LINE.test(line.trimEnd())) {
      summary = trimmed;
      lookingForException = false;
    }

    followsSeparator = CHAIN_SEPARATORS.includes(trimmed);
  }

  return summary ?? fallback;
};

export const getJobTracebackSummary = (data: unknown): string | null => {
  const text =
    Array.isArray(data) && data.every((line) => typeof line === "string") ? data.join("\n") : data;

  return hasSaltTraceback(text) ? getTracebackSummary(text) : null;
};
