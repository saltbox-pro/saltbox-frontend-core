import { parseDocument } from "yaml";
import { Scalar, YAMLMap, YAMLSeq } from "yaml/types";

// Compare significant digits and decimal position before accepting a JS round trip.
function decimal(value: string) {
  const [mantissa, exponent = "0"] = value.toLowerCase().split("e");
  const [whole, fraction = ""] = mantissa.replace(/^[+-]/, "").split(".");
  const digits = (whole + fraction).replace(/^0+/, "");
  return digits
    ? [digits.replace(/0+$/, ""), digits.length - fraction.length + Number(exponent)].join("e")
    : "0";
}

export function encodeNumber(raw: string, float: boolean) {
  const value = Number(raw);
  if (
    !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw) ||
    !Number.isFinite(value) ||
    decimal(raw) !== decimal(String(value))
  )
    throw new Error("Invalid number");
  const encoded = Object.is(value, -0) ? "-0" : String(value);
  return float && Number.isInteger(value) ? encoded + ".0" : encoded;
}

function encodeNode(node: unknown, depth: number): string {
  if (depth > 8) throw new Error("Too deeply nested");
  if (node === null) return "null";
  if (node instanceof Scalar && !node.tag) {
    if (typeof node.value !== "number") return JSON.stringify(node.value);
    const raw = node.cstNode?.rawValue ?? "";
    return encodeNumber(raw, /[.eE]/.test(raw));
  }
  if (node instanceof YAMLSeq && !node.tag)
    return "[" + node.items.map((item) => encodeNode(item, depth + 1)).join(",") + "]";
  if (node instanceof YAMLMap && !node.tag) {
    const keys = new Set<string>();
    const entries = node.items.map(({ key, value }) => {
      if (
        !(key instanceof Scalar) ||
        key.tag ||
        typeof key.value !== "string" ||
        keys.has(key.value)
      )
        throw new Error("Expected unique string keys");
      keys.add(key.value);
      return JSON.stringify(key.value) + ":" + encodeNode(value, depth + 1);
    });
    return "{" + entries.join(",") + "}";
  }
  throw new Error("Unsupported YAML node");
}

export function encodeStructured(text: string) {
  const doc = parseDocument(text, { keepCstNodes: true, maxAliasCount: 0 });
  if (doc.errors.length || doc.warnings.length) throw new Error("Invalid YAML");
  return encodeNode(doc.contents, 0);
}
