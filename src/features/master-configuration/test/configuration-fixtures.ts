import type {
  ConfigurationUpdate,
  MasterConfigurationView,
} from "@saltbox/saltbox-core-api-client";

export const initial: MasterConfigurationView = {
  editable: true,
  confirmed_at: null,
  error: null,
  salt_version: null,
  bridge_version: null,
  parameters: [],
};
export const change: ConfigurationUpdate = {
  action: "save",
  operation_id: "00000000-0000-4000-8000-000000000001",
  changes: [{ section: "salt", name: "loop_interval", value: 75 }],
};

export const savedConfiguration: MasterConfigurationView = { ...initial, result: "saved" };
