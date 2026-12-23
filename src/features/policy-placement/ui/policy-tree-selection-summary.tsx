import { CloseOutlined } from "@ant-design/icons";
import { Badge, Button, Flex, theme, Tooltip } from "antd";
import { useTranslation } from "react-i18next";

type Props = { count: number; onClear: () => void };

export function PolicyTreeSelectionSummary({ count, onClear }: Props) {
  const { t: tCommon } = useTranslation("common");
  const { token } = theme.useToken();
  const clearLabel = tCommon("selected-items-counter.clear-selection");

  return (
    <Flex
      align="center"
      gap={token.marginXS}
      style={{
        minHeight: token.controlHeight,
        paddingInline: `${token.paddingSM}px ${token.paddingXXS}px`,
        border: `1px solid ${token.colorBorder}`,
        borderRadius: token.borderRadius,
      }}
    >
      <Flex role="status" align="center" gap={6}>
        {tCommon("selected-items-counter.selected")}
        <Badge count={count} overflowCount={Infinity} color={token.colorPrimary} />
      </Flex>
      <Tooltip title={clearLabel} trigger={["hover", "focus"]}>
        <Button
          aria-label={clearLabel}
          type="text"
          size="small"
          icon={<CloseOutlined />}
          style={{ marginRight: 0, color: token.colorTextSecondary }}
          onClick={onClear}
        />
      </Tooltip>
    </Flex>
  );
}
