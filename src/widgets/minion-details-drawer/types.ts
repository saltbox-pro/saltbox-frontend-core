export type MinionDetailsDrawerOpenParams =
  | { slug: string; minionId: string; innerId: string; fromLink?: boolean; drawerId?: string }
  | { masterId: string; minionId: string; drawerId?: string };
