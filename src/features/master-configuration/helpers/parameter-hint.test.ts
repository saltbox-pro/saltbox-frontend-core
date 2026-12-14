import type { ConfigurationParameter } from "@saltbox/saltbox-core-api-client-next";

import en from "../../../locales/en/base.json";
import ru from "../../../locales/ru/base.json";

import { descriptionKey, groupNames, risk } from "./additional";
import { draftRows } from "./editor";

const [custom] = draftRows([], { "salt.state_output_diff": "true" });
const standard: ConfigurationParameter = { ...custom, kind: "string", name: "transport" };

it("distinguishes a critical setting, a regular one and an additional override", () => {
  expect(risk(standard)).toBe("transport");
  expect(risk({ ...standard, name: "log_level" })).toBeUndefined();
  expect(risk(custom)).toBe("custom");
  expect(descriptionKey(custom)).toBe("catalogHelp.state_output_diff");
  expect(descriptionKey({ ...custom, name: "future_option" })).toBe("catalogHelp.future_option");
});

it("keeps the separate meanings of the two log_level settings", () => {
  const log = { ...standard, name: "log_level" };
  expect(descriptionKey(log)).toBe("descriptions.log_level");
  expect(descriptionKey({ ...log, section: "bridge" })).toBe("descriptions.bridgeLogLevel");
});

it.each([ru.configuration, en.configuration])(
  "provides help and risk messages in both languages",
  (messages) => {
    const names = Object.keys(messages.labels);
    const salt = new Set(Object.values(groupNames).flat());
    const rows = names.map(
      (name): ConfigurationParameter => ({
        ...standard,
        name,
        section: salt.has(name) ? "salt" : "bridge",
      })
    );
    rows.push({ ...standard, name: "log_level", section: "bridge" });
    expect(rows).toHaveLength(46);
    for (const row of rows)
      expect(messages).toHaveProperty(descriptionKey(row), expect.any(String));
    const warnings = [...rows, custom].map(risk).filter(Boolean);
    expect(Object.keys(messages.risks).sort()).toEqual(warnings.sort());
    expect(messages.catalogHelp.state_output_diff).toBeTruthy();
    expect(messages.noDescription).toBeTruthy();
    expect(Object.keys(messages.catalogHelp)).toEqual(Object.keys(ru.configuration.catalogHelp));
  }
);
