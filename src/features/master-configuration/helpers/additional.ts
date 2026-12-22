import type { ConfigurationParameter } from "@saltbox/saltbox-core-api-client";
import { stringify } from "yaml";

import { encodeStructured, encodeNumber } from "./option-encoding";

export const kinds = ["string", "boolean", "integer", "number", "array", "object", "null"];
export const groupNames = {
  connection: [
    "transport",
    "publish_port",
    "ret_port",
    "max_minions",
    "con_cache",
    "tcp_keepalive",
    "tcp_keepalive_cnt",
    "tcp_keepalive_idle",
    "tcp_keepalive_intvl",
  ],
  access: ["auto_accept", "open_mode", "minimum_auth_version", "ping_on_rotate"],
  presence: [
    "presence_events",
    "loop_interval",
    "detect_remote_minions",
    "remote_minions_port",
    "minion_data_cache",
  ],
  jobs: [
    "worker_threads",
    "timeout",
    "gather_job_timeout",
    "maintenance_interval",
    "max_event_size",
    "event_return_queue",
    "failhard",
    "state_verbose",
  ],
  storage: ["job_cache", "job_cache_store_endtime", "keep_jobs_seconds", "pillar_cache"],
  files: ["file_recv", "file_recv_max_size", "file_buffer_size"],
  logging: ["log_level", "log_level_logfile"],
};

export const parameterGroups = ["custom", ...Object.keys(groupNames), "other", "bridge"];

export function getParameterGroup(row: ConfigurationParameter) {
  if (row.section === "bridge") return "bridge";
  if (row.kind === "custom") return "custom";
  return Object.entries(groupNames).find(([, names]) => names.includes(row.name))?.[0] ?? "other";
}

const criticalOptions = new Set([
  "auto_accept",
  "open_mode",
  "minimum_auth_version",
  "file_recv",
  "publish_port",
  "ret_port",
  "transport",
  "max_minions",
  "redis_ssl_use",
  "redis_ssl_cert_reqs",
  ...groupNames.presence,
]);

export function risk(row: ConfigurationParameter) {
  if (row.kind === "custom") return "custom";
  return criticalOptions.has(row.name) ? row.name : undefined;
}

export function descriptionKey(row: ConfigurationParameter) {
  if (row.kind === "custom") return "catalogHelp." + row.name;
  return (
    "descriptions." +
    (row.section === "bridge" && row.name === "log_level" ? "bridgeLogLevel" : row.name)
  );
}

export function additionalType(encoded?: string) {
  if (encoded === undefined) return "string";
  if (/^-?\d+[.eE]/.test(encoded)) return "number";
  const value: unknown = JSON.parse(encoded);
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return Number.isInteger(value) ? "integer" : typeof value;
}

function safeValue(value: unknown, depth = 0): boolean {
  if (depth > 8) return false;
  if (typeof value === "number")
    return Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER;
  if (typeof value === "string")
    return !/-----BEGIN |sdb:\/\/|:\/\/[^/\s]+@|\b(?:bearer|basic)\s+\S+|(?:password|passwd|secret|token|credential|(?:private|api|access)[_-]?key|authori[sz]ation|cookie)["']?\s*[:=]/i.test(
      value
    );
  if (value && typeof value === "object")
    return Object.entries(value).every(
      ([key, v]) =>
        !/(pass|secret|token|credential|private.?key|api.?key|access.?key|authori[sz]ation|cookie|__proto__|constructor|prototype)/i.test(
          key
        ) &&
        safeValue(key) &&
        safeValue(v, depth + 1)
    );
  return value === null || typeof value === "boolean";
}

export function invalidOptionName(name: string) {
  return (
    name === "saltbox_bridge" ||
    !/^[a-z][a-z0-9_]{0,95}$/.test(name) ||
    /pass|secret|token|key|credential|private|auth|cert|pki|include|reactor|engine|renderer|schedule|module|__proto__|constructor|prototype|^(id|user|root|interface|file_roots|peer|syndic|pillar|ssh|ssl|tls|sudo|gitfs|sdb|cachedir)(_|$)/i.test(
      name
    )
  );
}

export function initialText(encoded?: string) {
  if (encoded === undefined) return "";
  const kind = additionalType(encoded);
  if (kind === "string") return String(JSON.parse(encoded));
  if (kind !== "array" && kind !== "object") return encoded;
  // Fall back to flow-style YAML if formatting would change the numeric types.
  const formatted = stringify(JSON.parse(encoded));
  return encodeOption(kind, formatted) === encoded ? formatted : encoded;
}

export function encodeOption(kind: string, text: string): string | undefined {
  if (text.length > 16384) return;
  try {
    let encoded: string;
    if (kind === "array" || kind === "object") encoded = encodeStructured(text);
    else if (kind === "string") encoded = JSON.stringify(text);
    else if (kind === "null") encoded = "null";
    else if (kind === "boolean") encoded = text.trim();
    else encoded = encodeNumber(text.trim(), kind === "number");
    if (additionalType(encoded) !== kind || !safeValue(JSON.parse(encoded))) return;
    if (encodeURIComponent(encoded).replace(/%[0-9A-F]{2}/g, "_").length > 16384) return;
    return encoded;
  } catch {
    return;
  }
}
