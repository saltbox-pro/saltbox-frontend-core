import { getJobTracebackSummary, getTracebackSummary } from "./salt-traceback";

const marker = "Traceback (most recent call last):";
const cause = "The above exception was the direct cause of the following exception:";
const handling = "During handling of the above exception, another exception occurred:";
const traceback = (error: string) => `${marker}\n  File "<stdin>", line 6, in <module>\n${error}`;

describe("getTracebackSummary", () => {
  it.each([
    ["stderr", cause],
    ["stdout", handling],
  ])("follows the exception chain after %s", (stream, separator) => {
    const comment = [
      traceback("ValueError: first error"),
      `${stream}:\ntool reported failure`,
      separator,
      traceback("RuntimeError: final error"),
    ].join("\n\n");

    expect(getTracebackSummary(comment)).toBe("RuntimeError: final error");
  });

  it.each([
    ["stderr", "\n"],
    ["stdout", " "],
  ])("ignores an independent exception chain in %s", (stream, spacing) => {
    const error = "salt.exceptions.CommandExecutionError: command failed";
    const comment = [
      traceback(error),
      `${stream}:${spacing}${traceback("ValueError: command error")}`,
      handling,
      traceback("RuntimeError: command failure"),
    ].join("\n");

    expect(getTracebackSummary(comment)).toBe(error);
  });

  it.each([cause, "stderr: details"])("falls back for a truncated traceback before %s", (end) => {
    const comment = traceback(end);
    expect(getTracebackSummary(comment)).toBe(comment);
  });

  it("uses the last exception across multiple links and keeps command details out", () => {
    const lines = [
      traceback("ValueError: first"),
      cause,
      traceback("TypeError: second"),
      handling,
      traceback("RuntimeError: final"),
      "stderr: details",
    ];

    expect(getJobTracebackSummary(lines)).toBe("RuntimeError: final");
    expect(getJobTracebackSummary(lines.join("\r\n"))).toBe("RuntimeError: final");
  });

  it("keeps a traceback marker in the exception message", () => {
    const error = `RuntimeError: ${marker} missing`;
    expect(getTracebackSummary(traceback(error))).toBe(error);
  });

  it("ignores a traceback marker in a source line", () => {
    const comment = traceback(`    print("${marker}")\nValueError: not found`);
    expect(getTracebackSummary(comment)).toBe("ValueError: not found");
  });

  it.each(["stderr", "stdout"])("ignores a quoted marker in %s diagnostics", (stream) => {
    const comment = [
      traceback("ValueError: first"),
      `${stream}: tool logged '${marker}' in a file`,
      cause,
      traceback("RuntimeError: final"),
    ].join("\n");

    expect(getTracebackSummary(comment)).toBe("RuntimeError: final");
  });

  it.each([
    ["a separator", cause],
    ["a traceback header", `${handling}\n\n${marker}`],
  ])("keeps the last complete exception when the chain ends with %s", (_, end) => {
    const comment = [
      traceback("ValueError: first"),
      cause,
      traceback("RuntimeError: last complete"),
      "stderr: details",
      end,
    ].join("\n");

    expect(getTracebackSummary(comment)).toBe("RuntimeError: last complete");
  });

  it("prefers the outer exception when a chain after a command traceback is ambiguous", () => {
    const error = "salt.exceptions.CommandExecutionError: command failed";
    const comment = [
      traceback(error),
      "stderr:",
      traceback("ValueError: tool"),
      handling,
      traceback("OSError: tool failed"),
      cause,
      traceback("RuntimeError: final"),
    ].join("\n\n");

    expect(getTracebackSummary(comment)).toBe(error);
  });

  it("recognizes the first traceback after the Salt state prefix", () => {
    const comment = `An exception occurred in this state: ${traceback("ValueError: failed")}`;
    expect(getTracebackSummary(comment)).toBe("ValueError: failed");
  });

  it("follows the outer chain after mixed command output", () => {
    const comment = [
      traceback("ValueError: first"),
      "stdout: progress",
      "stderr:",
      "tool reported failure",
      handling,
      traceback("RuntimeError: final"),
    ].join("\r\n");

    expect(getTracebackSummary(comment)).toBe("RuntimeError: final");
  });
});
