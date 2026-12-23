import type { PolicyModel } from "@saltbox/saltbox-core-api-client";
import { Alert, Button, Flex, Skeleton } from "antd";
import { observer } from "mobx-react-lite";
import { useTranslation } from "react-i18next";

import { PolicyPosition, resolvePolicyTitle } from "saltbox-core/features/policy-placement";

import type { PolicyEditor } from "../model/policy-editor";

export const PolicyDetails = observer(function PolicyDetails({
  editor: e,
  policy,
  placement,
  loading,
  onEdit,
}: {
  editor: PolicyEditor;
  policy: PolicyModel;
  placement: PolicyEditor["placement"];
  loading: boolean;
  onEdit: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const collectionName = policy.target_collection.title || e.slug;
  const row = placement.tree?.byId.get(policy.id);
  return (
    <Skeleton active loading={loading}>
      {e.unknown ? (
        <Alert
          type="error"
          message={t("policy-edit.unknown")}
          action={<Button onClick={onEdit}>{t("policy-edit.retry")}</Button>}
        />
      ) : !row || e.readIssue ? (
        <Alert
          type="warning"
          message={t(e.readIssue ?? "policy-edit.tree")}
          action={
            <Button disabled={e.checking} onClick={() => e.check()}>
              {tCommon("actions.retry")}
            </Button>
          }
        />
      ) : (
        <Flex vertical gap="large">
          {e.moved && <Alert type="warning" message={t("policy-edit.moved")} />}
          <PolicyPosition
            store={placement}
            collectionName={collectionName}
            existingId={policy.id}
            currentTitle={resolvePolicyTitle(policy.task_template, i18n.language, policy.fun)}
            full={e.moved}
          />
        </Flex>
      )}
    </Skeleton>
  );
});
