import { action, observable } from "mobx";

const writes = observable.map<string, symbol>();

export const isPolicyWriting = (id: string) => writes.has(id);

export const reservePolicyWrite = action((id: string) => {
  if (writes.has(id)) return;
  const token = Symbol();
  writes.set(id, token);
  return action(() => {
    if (writes.get(id) === token) writes.delete(id);
  });
});
