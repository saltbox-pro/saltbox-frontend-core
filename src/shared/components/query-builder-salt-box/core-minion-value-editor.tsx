import { SaltBoxOptionsValueEditor, ValueEditorProps } from "@saltbox/saltbox-frontend-common";
import { FC, useMemo } from "react";

import { createMinionFilterGetOptions } from "saltbox-core/shared/services/minion-filter-values";

type CoreMinionValueEditorInnerProps = ValueEditorProps & { slug: string };

const CoreMinionValueEditorInner: FC<CoreMinionValueEditorInnerProps> = ({ slug, ...props }) => {
  const getOptions = useMemo(() => createMinionFilterGetOptions(slug), [slug]);

  return <SaltBoxOptionsValueEditor getOptions={getOptions} remoteOptions {...props} />;
};

export const CoreMinionValueEditor =
  (slug: string): FC<ValueEditorProps> =>
  (props) => <CoreMinionValueEditorInner slug={slug} {...props} />;
