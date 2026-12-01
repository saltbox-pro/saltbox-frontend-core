import { Button, Skeleton } from "antd";

interface MinionCollectionsSectionProps {
  collectionsCount?: number | null;
  onOpenPoliciesTab?: () => void;
}

export function MinionCollectionsSection({
  collectionsCount,
  onOpenPoliciesTab,
}: MinionCollectionsSectionProps) {
  if (collectionsCount == null) {
    return <Skeleton.Input active size="small" />;
  }

  if (collectionsCount === 0) {
    return 0;
  }

  if (!onOpenPoliciesTab) {
    return collectionsCount;
  }

  return (
    <Button type="link" style={{ padding: 0, height: "auto" }} onClick={onOpenPoliciesTab}>
      {collectionsCount}
    </Button>
  );
}
