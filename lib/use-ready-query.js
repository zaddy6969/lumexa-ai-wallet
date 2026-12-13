import { useSyncExternalStore } from "react";
const subscribe = () => () => {};
export function useReadyQuery(router) {
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
  return mounted && router.isReady;
}
