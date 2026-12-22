import type { TaskData, TaskTemplateModel } from "@saltbox/saltbox-core-api-client";
import {
  createAjvValidator,
  isValidDataWithAjv,
  maskPasswordFields,
} from "@saltbox/saltbox-frontend-common";
import cloneDeep from "lodash-es/cloneDeep";

import { isDefaultTaskTemplate } from "saltbox-core/shared/sls-templates";

function applyTemplateDefaults(data: TaskData, template: TaskTemplateModel): TaskData {
  const schema = template.json_schema;
  if (!schema || isDefaultTaskTemplate(template)) {
    return data;
  }

  // Core skips empty arguments before applying the template defaults. Ajv mutates its input.
  const parameters = cloneDeep(data);
  if (!parameters.args?.length) {
    delete parameters.args;
  }
  if (parameters.kwargs && !Object.keys(parameters.kwargs).length) {
    delete parameters.kwargs;
  }

  try {
    const ajv = createAjvValidator({ useDefaults: true, strict: false });
    return isValidDataWithAjv({ data: parameters, schema, ajv }) ? parameters : data;
  } catch {
    return data;
  }
}

export function getTaskOverviewParameters(data: TaskData, template: TaskTemplateModel): TaskData {
  return maskPasswordFields(
    applyTemplateDefaults(data, template),
    template.json_schema,
    template.ui_schema
  );
}
