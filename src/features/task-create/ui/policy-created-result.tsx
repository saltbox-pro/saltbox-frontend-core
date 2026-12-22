import { Alert, Button, Flex, Spin } from "antd";
import { observer } from "mobx-react-lite";
import { useTranslation } from "react-i18next";

import { PolicyPosition, type PolicyPlacementStore } from "saltbox-core/features/policy-placement";

type Props = {
  placement: PolicyPlacementStore;
  collectionName: string;
  onOpen: (id: string) => void;
};

export const PolicyCreatedResult = observer(function PolicyCreatedResult({
  placement,
  collectionName,
  onOpen,
}: Props) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const { saved, createdPolicy, loader } = placement;
  if (!saved) return null;
  return (
    <Flex vertical gap="middle">
      <Alert
        type="success"
        showIcon
        message={t("policy-create.policy-created-successfully")}
        description={saved.id}
      />
      {loader.isLoading ? (
        <Spin />
      ) : createdPolicy ? (
        <>
          {!placement.matchesPreview && (
            <Alert type="warning" showIcon message={t("policy-placement.actual-order")} />
          )}
          <PolicyPosition store={placement} collectionName={collectionName} createdId={saved.id} />
        </>
      ) : (
        <Alert
          type="warning"
          showIcon
          message={t("policy-placement.unverified")}
          action={<Button onClick={loader.retry}>{tCommon("actions.retry")}</Button>}
        />
      )}
      <Flex justify="flex-end">
        <Button type="primary" onClick={() => onOpen(saved.id)}>
          {t("policy-placement.open")}
        </Button>
      </Flex>
    </Flex>
  );
});
