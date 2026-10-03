import type { ScanStatus } from "@melomano/api-types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getJson, sendJson } from "./client";

const SCAN = "/api/scan";

/** Scan status, polled every 2 s while a scan runs (from the web or the CLI). */
export const useScanStatus = () =>
  useQuery({
    queryKey: [SCAN],
    queryFn: ({ signal }) => getJson<ScanStatus>(SCAN, signal),
    refetchInterval: (query) => (query.state.data?.running ? 2000 : false),
    staleTime: 0,
  });

export function useStartScan() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => sendJson<{ status: "started" }>("POST", SCAN),
    // Also after a 409 scan_in_progress: the status then shows the running scan.
    onSettled: () => client.invalidateQueries({ queryKey: [SCAN] }),
  });
}
