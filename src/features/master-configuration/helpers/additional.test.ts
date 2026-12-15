import { parse } from "yaml";

import { additionalType, encodeOption, initialText, invalidOptionName, risk } from "./additional";
import { asYaml } from "./configuration";
import { changedFields, draftRows, preview } from "./editor";

it("keeps typed additional values through the editor, request and YAML", () => {
  const values = [
    ["string", "true", '"true"'],
    ["boolean", "false", "false"],
    ["integer", "0", "0"],
    ["number", "1.5", "1.5"],
    ["number", "1", "1.0"],
    ["object", "a: [1, true]", '{"a":[1,true]}'],
    ["array", "- a\n- b", '["a","b"]'],
    ["null", "", "null"],
  ];
  for (const [kind, text, encoded] of values) {
    expect(encodeOption(kind, text)).toEqual(encoded);
    expect(additionalType(encoded)).toBe(kind);
    const draft = { "salt.example": encoded };
    const rows = draftRows([], draft);
    expect(risk(rows[0])).toBe("custom");
    expect(changedFields(rows, draft)).toEqual([
      { section: "salt", name: "example", value: encoded, custom: true },
    ]);
    const saved = [{ ...rows[0], values: { saved: encoded } }];
    expect(parse(asYaml(saved, "saved"))).toEqual({ salt: { example: JSON.parse(encoded) } });
    expect(changedFields(saved, { "salt.example": null })[0].value).toBeNull();
    expect(asYaml(saved, "running")).toBe("");
  }
});
it.each([
  ["object", '1: one\n"1": two'],
  ["object", "a: {true: x}"],
  ["array", "[1.00000000000000001]"],
  ["integer", "1.00000000000000001"],
  ["number", "1e-500"],
  ["object", "bad: ["],
  ["object", "a: 1\na: 2"],
  ["object", "a: &a [1]\nb: *a"],
  ["object", "a: {token: x}"],
  ["string", "sdb://example"],
  ["object", "headers: {Authorization: example}"],
  ["array", "- headers: {Proxy-Authorization: example}"],
  ["string", "Bearer example"],
  ["string", "Basic example"],
  ["string", "Cookie: example"],
  ["array", "{}"],
  ["integer", "1.1"],
  ["integer", "9007199254740992"],
  ["number", "1e999"],
  ["string", "ю".repeat(8192)],
])("rejects unsafe or invalid %s input", (kind, text) => {
  expect(encodeOption(kind, text)).toBeUndefined();
});
it("omits a file log level inherited from the controller when applying other changes", () => {
  const [row] = draftRows([], { "salt.example": "true" });
  expect(
    preview(
      [
        {
          ...row,
          kind: "string",
          name: "log_level_logfile",
          values: { running: "warning", saved: null },
        },
      ],
      {},
      "apply"
    )
  ).toEqual([]);
});

it("preserves nested numeric types when reopening a custom option", () => {
  const encoded = encodeOption("object", "items: [1, 1.0, 2e0, 0.125]");
  expect(encoded).toBe('{"items":[1,1.0,2.0,0.125]}');
  expect(encodeOption("object", initialText(encoded))).toBe(encoded);
});

it("reserves the Bridge configuration section for managed settings", () => {
  expect(invalidOptionName("saltbox_bridge")).toBe(true);
  expect(invalidOptionName("saltbox_bridge_extra")).toBe(false);
});
