import type { ConfigurationParameter } from "@saltbox/saltbox-core-api-client-next";
import { parseDocument } from "yaml";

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
  if (/^-?\d+\.0+$/.test(encoded)) return "number";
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

export function encodeOption(kind: string, text: string): string | undefined {
  if (text.length > 16384) return;
  try {
    let value: unknown = text;
    if (kind === "array" || kind === "object") {
      const doc = parseDocument(text, { maxAliasCount: 0 });
      if (doc.errors.length || doc.warnings.length) return;
      value = doc.toJSON();
    } else if (kind !== "string") value = JSON.parse(kind === "null" ? "null" : text);
    if (!safeValue(value)) return;
    const encoded = JSON.stringify(value);
    const actual = additionalType(encoded);
    if (actual !== kind && !(kind === "number" && actual === "integer")) return;
    if (encodeURIComponent(encoded).replace(/%[0-9A-F]{2}/g, "_").length > 16384) return;
    if (kind === "number" && actual === "integer") return encoded + ".0";
    return encoded;
  } catch {
    return;
  }
}
