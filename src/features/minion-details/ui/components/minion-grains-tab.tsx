import { MinionDetailSchema } from "@saltbox/saltbox-core-api-client";
import { CopyToClipboardButton } from "@saltbox/saltbox-frontend-common";
import { Flex, Spin } from "antd";
import ReactJson from "react-json-view";

interface MinionGrainsTabProps {
  minion: MinionDetailSchema;
  isRefreshing?: boolean;
}

export function MinionGrainsTab({ minion, isRefreshing = false }: MinionGrainsTabProps) {
  const combinedGrains = { ...minion.grains, ...minion.additional_grains };

  return (
    <Spin spinning={isRefreshing}>
      <div>
        <Flex justify="flex-end" style={{ marginBottom: 8 }}>
          <CopyToClipboardButton text={JSON.stringify(combinedGrains, null, 2)} />
        </Flex>
        <ReactJson
          displayDataTypes={false}
          enableClipboard={false}
          name={false}
          displayObjectSize={false}
          src={combinedGrains}
          collapsed={1}
        />
      </div>
    </Spin>
  );
}
