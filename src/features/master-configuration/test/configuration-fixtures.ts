import type {
  ConfigurationUpdate,
  MasterConfigurationView,
} from "@saltbox/saltbox-core-api-client";

export const initial: MasterConfigurationView = {
  revision: 1,
  editable: true,
  checked_at: null,
  confirmed_at: null,
  stale: false,
  error: null,
  salt_version: null,
  bridge_version: null,
  parameters: [],
};
export const change: ConfigurationUpdate = {
  action: "save",
  revision: 1,
  operation_id: "00000000-0000-4000-8000-000000000001",
  changes: [{ section: "salt", name: "loop_interval", value: 75 }],
};

export const savedConfiguration = {
  ...initial,
  revision: 2,
  edit_token: "new",
  operation: {
    operation_id: change.operation_id,
    action: "save",
    result: "saved",
    actor: "user",
    requested_at: "2026-12-01T10:00:00Z",
  },
};
