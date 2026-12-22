import type { TaskData, TaskTemplateModel } from "@saltbox/saltbox-core-api-client";
import { isJsonSchemaRecord, maskPasswordFields } from "@saltbox/saltbox-frontend-common";

import { isDefaultTaskTemplate } from "saltbox-core/shared/sls-templates";

function applyTemplateDefaults(data: TaskData, template: TaskTemplateModel): TaskData {
  const schema = template.json_schema;
  if (!schema || isDefaultTaskTemplate(template)) {
    return data;
  }

  // Core skips empty arguments and applies defaults to missing objects as a whole.
  const parameters: TaskData = {};
  const args = data.args?.length ? data.args : schema.properties?.args?.default;
  if (Array.isArray(args)) {
    parameters.args = args;
  }

  const kwargsSchema = schema.properties?.kwargs;
  if (!data.kwargs || !Object.keys(data.kwargs).length) {
    if (isJsonSchemaRecord(kwargsSchema?.default)) {
      parameters.kwargs = kwargsSchema.default;
    }
    return parameters;
  }

  // Only apply direct argument defaults. Nested pillar defaults can be user preferences.
  const kwargs = { ...data.kwargs };
  const properties: unknown = kwargsSchema?.properties;
  if (isJsonSchemaRecord(properties)) {
    for (const [key, property] of Object.entries(properties)) {
      if (key === "pillar" || key in kwargs || !isJsonSchemaRecord(property)) {
        continue;
      }
      if ("default" in property) {
        kwargs[key] = property.default;
      }
    }
  }

  return { ...parameters, kwargs };
}

export function getTaskOverviewParameters(data: TaskData, template: TaskTemplateModel): TaskData {
  return maskPasswordFields(
    applyTemplateDefaults(data, template),
    template.json_schema,
    template.ui_schema
  );
}
