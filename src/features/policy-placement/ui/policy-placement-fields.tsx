import { PolicyCondition } from "@saltbox/saltbox-core-api-client";
import { Alert, Col, Form, Row, Select, Space, TreeSelect } from "antd";
import { observer } from "mobx-react-lite";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { PolicyConditionTag } from "saltbox-core/shared/components/task/policy-condition-tag";
import { getExecutionStatusLabelKey, getPolicyMigration } from "saltbox-core/shared/execution";

import {
  DEFAULT_POLICY_WEIGHT,
  defaultPlacement,
  isIntegerText,
  parseWeight,
  type PlacementDraft,
} from "../helpers/placement";
import { policyLabel } from "../helpers/policy-label";
import type { PolicyPlacementStore } from "../store/policy-placement-store";

import { PolicyPosition } from "./policy-position";
import { PolicyWeightInput } from "./policy-weight-input";

type Props = {
  store: PolicyPlacementStore;
  collectionName: string;
  templateTitle: string;
  showPreview: boolean;
};

export const PolicyPlacementFields = observer(function PolicyPlacementFields({
  store,
  collectionName,
  templateTitle,
  showPreview,
}: Props) {
  const { t, i18n } = useTranslation();
  const form = Form.useFormInstance<PlacementDraft>();
  const description = Form.useWatch("description", form);
  const parentId = Form.useWatch("parent_id", form) ?? "";
  const weight = Form.useWatch("weight", form) ?? defaultPlacement.weight;
  const currentWeight = parseWeight(weight);
  const condition = Form.useWatch("condition", form);
  const isMissing = !!parentId && !!store.tree && !store.tree.byId.has(parentId);
  const { tree } = store;
  const options = useMemo(() => {
    const root = t("policy-placement.root");
    const policies = Array.from(tree?.byId.values() ?? [], (row) => {
      const status = row.status?.type;
      const conflict = getPolicyMigration(row.status?.data)?.blocked;
      const label = [
        policyLabel(row, i18n.language),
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
    return [{ id: "", value: "", label: root, title: root, searchText: root }, ...policies];
  }, [tree, t, i18n.language]);

  return (
    <>
      {currentWeight !== undefined && store.hasPositionChanged(parentId, currentWeight) && (
        <Alert type="warning" showIcon message={t("policy-placement.changed")} />
      )}

      <Form.Item
        name="parent_id"
        validateStatus={isMissing ? "error" : undefined}
        help={isMissing ? t("policy-placement.removed") : undefined}
        label={t("policy-placement.parent")}
        rules={[
          {
            validator: async (_, id: string) => {
              if (id && !store.tree?.byId.has(id)) throw new Error(t("policy-placement.removed"));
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
          loading={store.loader.isLoading}
          disabled={!store.ready}
          onChange={(id: string) => {
            if (!id) {
              form.setFieldValue("condition", undefined);
            } else if (!parentId) {
              form.setFieldValue("condition", PolicyCondition.Any);
            }
          }}
        />
      </Form.Item>
      <Row gutter={16}>
        <Col span={12}>
          <Form.Item
            name="weight"
            label={t("policy-placement.order")}
            tooltip={t("policy-placement.order-hint")}
            rules={[
              {
                validator: async (_, value: string) => {
                  if (parseWeight(value) !== undefined) return;
                  throw new Error(
                    isIntegerText(value)
                      ? t("policy-placement.weight-out-of-range")
                      : t("policy-placement.invalid-weight")
                  );
                },
              },
            ]}
          >
            <PolicyWeightInput placeholder={String(DEFAULT_POLICY_WEIGHT)} />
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
              options={[
                { value: PolicyCondition.Any, label: t("policy-placement.any") },
                { value: PolicyCondition.OnlySuccess, label: t("policy-placement.success") },
              ]}
            />
          </Form.Item>
        </Col>
      </Row>
      {showPreview && (
        <PolicyPosition
          store={store}
          collectionName={collectionName}
          draftTitle={description?.trim() || templateTitle}
          draft={{ parent_id: parentId, condition, weight }}
        />
      )}
    </>
  );
});
