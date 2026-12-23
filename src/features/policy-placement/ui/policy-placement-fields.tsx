import { Alert, Col, Divider, Form, Row, Select, Skeleton, Space, TreeSelect } from "antd";
import { observer } from "mobx-react-lite";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { PolicyConditionTag } from "saltbox-core/shared/components/task/policy-condition-tag";
import { taskSettingLabels } from "saltbox-core/shared/constants/task-setting-labels";
import { getExecutionStatusLabelKey, getPolicyMigration } from "saltbox-core/shared/execution";
import { integerErrorKey } from "saltbox-core/shared/helpers/parse-integer";

import {
  conditionForParent,
  defaultPlacement,
  excludedParents,
  parseWeight,
  policyConditions,
  type PlacementDraft,
} from "../helpers/placement";
import { policyLabel, resolvePolicyTitle } from "../helpers/policy-label";
import type { PolicyPlacementStore } from "../store/policy-placement-store";

import { PolicyPosition } from "./policy-position";
import { PolicyWeightInput } from "./policy-weight-input";

type Props = {
  store: PolicyPlacementStore;
  collectionName: string;
  templateTitle: string;
  showPreview: boolean;
  loadingPreview?: boolean;
  existingId?: string;
  locked?: boolean;
};

export const PolicyPlacementFields = observer(function PolicyPlacementFields({
  store,
  collectionName,
  templateTitle,
  showPreview,
  loadingPreview = store.loader.isLoading && !store.tree,
  existingId,
  locked,
}: Props) {
  const { t, i18n } = useTranslation();
  const form = Form.useFormInstance<PlacementDraft>();
  const parentId = Form.useWatch("parent_id", form) ?? defaultPlacement.parent_id;
  const weight = Form.useWatch("weight", form) ?? defaultPlacement.weight;
  const currentWeight = parseWeight(weight);
  const condition = Form.useWatch("condition", form);
  const excluded = useMemo(
    () => (existingId && store.tree ? excludedParents(store.tree, existingId) : new Set<string>()),
    [existingId, store.tree]
  );
  const isMissing =
    !!parentId && !!store.tree && (!store.tree.byId.has(parentId) || excluded.has(parentId));
  const { tree } = store;
  const options = useMemo(() => {
    const root = t("policy-placement.root");
    const policies = Array.from(tree?.byId.values() ?? [], (row) => {
      const status = row.status?.type;
      const conflict = getPolicyMigration(row.status?.data)?.blocked;
      const label = [
        policyLabel(
          row.id,
          row.description?.trim() || resolvePolicyTitle(row.task_template, i18n.language)
        ),
        status && t(getExecutionStatusLabelKey(status)),
        conflict && t("policy-placement.conflict-label"),
      ]
        .filter(Boolean)
        .join(" · ");
      const number = `№${tree?.position.get(row.id)}`;
      return {
        id: row.id,
        pId: row.parent_id ?? null,
        value: row.id,
        label,
        searchText: `${number} ${label}`,
        title: (
          <Space size={6} title={label}>
            <span title={t("policy-placement.collection-position")}>{number}</span>
            {row.condition && <PolicyConditionTag condition={row.condition} />}
            {label}
          </Space>
        ),
      };
    });
    return [
      { id: "", value: "", label: root, title: root, searchText: root },
      ...policies.filter((item) => !excluded.has(item.id)),
    ];
  }, [tree, t, i18n.language, excluded]);

  return (
    <>
      {currentWeight !== undefined && store.hasPositionChanged(parentId, currentWeight) && (
        <Alert
          type="warning"
          showIcon
          message={t("policy-placement.changed", {
            confirmation: t("policy-placement.confirm-create"),
          })}
        />
      )}

      <Form.Item
        name="parent_id"
        validateStatus={isMissing ? "error" : undefined}
        help={isMissing ? t("policy-placement.removed") : undefined}
        label={t(taskSettingLabels.parent_id)}
        rules={[
          {
            validator: async (_, id: string) => {
              if (id && (!store.tree?.byId.has(id) || excluded.has(id)))
                throw new Error(t("policy-placement.removed"));
            },
          },
        ]}
      >
        <TreeSelect
          showSearch
          treeLine
          treeDefaultExpandAll
          treeDataSimpleMode
          treeNodeFilterProp="searchText"
          treeNodeLabelProp="label"
          treeData={options}
          disabled={locked || !store.ready}
          onChange={(id: string) => {
            if (!id || !parentId) form.setFieldValue("condition", conditionForParent(id));
          }}
        />
      </Form.Item>
      <Row gutter={16}>
        <Col span={12}>
          <Form.Item
            name="weight"
            label={t(taskSettingLabels.weight)}
            tooltip={t("policy-placement.order-hint", {
              equalWeights: t(
                existingId ? "policy-placement.equal-existing" : "policy-placement.equal-new"
              ),
            })}
            rules={[
              {
                validator: async (_, value: string) => {
                  if (parseWeight(value) !== undefined) return;
                  throw new Error(t(integerErrorKey(value)));
                },
              },
            ]}
          >
            <PolicyWeightInput placeholder={defaultPlacement.weight} />
          </Form.Item>
        </Col>
        <Col span={parentId ? 12 : 0}>
          <Form.Item
            hidden={!parentId}
            name="condition"
            label={t("execution.filter-fields.condition")}
            rules={[{ required: !!parentId, message: t("policy-placement.condition-required") }]}
          >
            <Select
              options={policyConditions.map(({ value, label }) => ({ value, label: t(label) }))}
            />
          </Form.Item>
        </Col>
      </Row>
      <Skeleton active loading={loadingPreview}>
        {showPreview && (
          <PolicyPosition
            existingId={existingId}
            store={store}
            collectionName={collectionName}
            currentTitle={templateTitle}
            draft={{ parent_id: parentId, condition, weight }}
          />
        )}
      </Skeleton>
      <Divider style={{ margin: 0 }} />
    </>
  );
});
