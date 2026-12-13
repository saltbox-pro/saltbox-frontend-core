import type { MinionDetailSchema } from "@saltbox/saltbox-core-api-client";

type Grains = MinionDetailSchema["grains"];

export function getMachineEnvironment(virtual: Grains["virtual"]) {
  const name = virtual?.trim();
  if (!name) return null;

  switch (name.toLowerCase()) {
    case "physical":
      return { kind: "physical" } as const;
    case "container":
      return { kind: "container" } as const;
    case "docker":
      return { kind: "docker", name: "Docker" } as const;
    default:
      return { kind: "platform", name } as const;
  }
}

export function formatMemory(total: Grains["mem_total"], language: string) {
  if (total == null || total <= 0) return null;
  const gigabytes = total >= 1024;
  const amount = gigabytes ? total / 1024 : total;
  return {
    value: amount.toLocaleString(language, { maximumFractionDigits: 1 }),
    unit: gigabytes ? "gb" : "mb",
  };
}

function getGpuName(gpu: unknown) {
  if (typeof gpu === "string") return gpu.trim();
  if (!gpu || typeof gpu !== "object") return "";
  const vendor = "vendor" in gpu && typeof gpu.vendor === "string" ? gpu.vendor.trim() : "";
  const model = "model" in gpu && typeof gpu.model === "string" ? gpu.model.trim() : "";
  return model.toLowerCase().startsWith(vendor.toLowerCase())
    ? model
    : [vendor, model].filter(Boolean).join(" ");
}

export function getHardwareSummary(grains: Grains) {
  const ssds = new Set(grains.ssds ?? []);
  const drives = new Set<unknown>([...ssds, ...(grains.disks ?? [])]);
  return {
    model: [grains.manufacturer, grains.productname].filter(Boolean).join(" "),
    cpu: grains.cpu_model
      ?.replace(/\((R|TM)\)/gi, "")
      .replace(/\s+/g, " ")
      .trim(),
    graphics: (grains.gpus ?? []).map(getGpuName).filter(Boolean),
    drives: [...drives]
      .filter((name): name is string => typeof name === "string" && !!name.trim())
      .map((name) => (ssds.has(name) ? `SSD · ${name}` : name)),
  };
}
