import { Tooltip } from "antd";
import type { ReactNode } from "react";

interface ActionButtonWithTooltipProps {
  title?: string;
  focusLabel?: string;
  disabled: boolean;
  children: ReactNode;
}

export function ActionButtonWithTooltip({
  title,
  focusLabel,
  disabled,
  children,
}: ActionButtonWithTooltipProps) {
  if (!disabled || !title) {
    return <>{children}</>;
  }

  return (
    <Tooltip title={title} trigger={focusLabel ? ["hover", "focus"] : "hover"}>
      <span
        role={focusLabel ? "group" : undefined}
        aria-label={focusLabel}
        tabIndex={focusLabel ? 0 : undefined}
      >
        {children}
      </span>
    </Tooltip>
  );
}
