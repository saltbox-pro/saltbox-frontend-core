import { formatMemory, getHardwareSummary, getMachineEnvironment } from "./minion-hardware";

describe("getMachineEnvironment", () => {
  it.each([
    ["physical", { kind: "physical" }],
    ["VMware", { kind: "platform", name: "VMware" }],
    ["kvm", { kind: "platform", name: "kvm" }],
    ["container", { kind: "container" }],
    ["docker", { kind: "docker", name: "Docker" }],
    ["  ", null],
    [null, null],
  ] as const)("uses only the virtual grain (%s)", (virtual, expected) => {
    expect(getMachineEnvironment(virtual)).toEqual(expected);
  });
});

describe("formatMemory", () => {
  it("formats memory in the user language", () => {
    expect(formatMemory(31557, "ru")).toEqual({ value: "30,8", unit: "gb" });
    expect(formatMemory(1024, "en")).toEqual({ value: "1", unit: "gb" });
    expect(formatMemory(512, "en")).toEqual({ value: "512", unit: "mb" });
    expect(formatMemory(null, "ru")).toBeNull();
  });
});

describe("getHardwareSummary", () => {
  it("keeps SSDs reported separately, removes duplicate drives and leaves grains unchanged", () => {
    const grains = {
      cpu_model: "Intel(R) Core(TM) Ultra 5 125H",
      manufacturer: "HONOR",
      productname: "MRA-XXX",
      disks: ["sda", "sdb", null],
      ssds: ["nvme0n1", "sda"],
      gpus: [
        { vendor: "Intel", model: "Intel UHD Graphics" },
        { vendor: "AMD", model: "Radeon" },
      ],
    };
    expect(getHardwareSummary(grains)).toEqual({
      model: "HONOR MRA-XXX",
      cpu: "Intel Core Ultra 5 125H",
      drives: ["SSD · nvme0n1", "SSD · sda", "sdb"],
      graphics: ["Intel UHD Graphics", "AMD Radeon"],
    });
    expect(grains.cpu_model).toBe("Intel(R) Core(TM) Ultra 5 125H");
  });

  it("does not invent missing hardware", () => {
    expect(getHardwareSummary({})).toEqual({ model: "", cpu: undefined, drives: [], graphics: [] });
  });
});
