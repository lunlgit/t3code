import {
  mobileUsagePanelLayout,
  type ThreadUsageRequest,
} from "@t3tools/client-runtime/thread-usage";
import { useCallback, useLayoutEffect, useState, type RefObject } from "react";

type HeightRef = RefObject<{ getBoundingClientRect(): { height: number } } | null>;

export function useUsagePanelLayout(
  open: boolean,
  request: ThreadUsageRequest | null,
  overlayRef: HeightRef,
  panelRef: HeightRef,
  viewport: Parameters<typeof mobileUsagePanelLayout>[0],
  dismissKeyboard: () => void,
) {
  const [measurement, setMeasurement] = useState<{
    request: ThreadUsageRequest | null;
    height: number;
  } | null>(null);

  if (!open && measurement !== null) setMeasurement(null);

  // Read both views from the same native layout. The overlay can keep the same
  // total height across openings, in which case it sends no new layout event.
  const measurePanel = useCallback(() => {
    if (!open) return;
    const overlay = overlayRef.current?.getBoundingClientRect().height;
    const panel = panelRef.current?.getBoundingClientRect().height;
    if (overlay === undefined || panel === undefined || overlay <= panel) return;
    const height = overlay - panel;
    setMeasurement((previous) =>
      previous?.request === request && previous.height === height ? previous : { request, height },
    );
  }, [open, request, overlayRef, panelRef]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- measure the newly committed overlay before showing the report
  useLayoutEffect(measurePanel, [measurePanel]);

  const measured = open && measurement?.request === request;
  const layout = mobileUsagePanelLayout({
    ...viewport,
    composerHeight: measured ? measurement.height : viewport.composerHeight,
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a new report may yield native keyboard focus once after its first measurement
  useLayoutEffect(() => {
    if (measured) request?.onPanelLayout(layout.dismissKeyboard, dismissKeyboard);
  }, [measured, request, layout.dismissKeyboard, dismissKeyboard]);

  return { layout, measurePanel };
}
