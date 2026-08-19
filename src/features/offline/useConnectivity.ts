import { useEffect, useState } from "react";

// navigator.onLine is a hint, not a guarantee (section 13) - an RPC can
// still fail with a real network error while it reports true. This hook is
// only used for the UI banner/indicator; the actual offline decision always
// comes from a failed request being classified as a network error
// (networkErrorClassifier), never from this flag alone.
export function useConnectivity(): boolean {
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return isOnline;
}
