import { observer } from "mobx-react-lite";

import { appStore } from "saltbox-core/store";

import { ActiveTab } from "./active-tab";

type Props = { masterId: string; active: boolean };

export const MasterConfigurationTab = observer(function MasterConfigurationTab({
  masterId,
  active,
}: Props) {
  const userId = appStore.authStore?.user?.profile?.sub;
  return active ? <ActiveTab key={`${masterId}:${userId}`} masterId={masterId} /> : null;
});
