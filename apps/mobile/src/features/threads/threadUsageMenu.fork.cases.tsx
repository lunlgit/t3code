import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { createThreadUsageRequest } from "@t3tools/client-runtime/thread-usage";
import * as Effect from "effect/Effect";
import { act, createRef, useImperativeHandle } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";

import { getComposerDraftSnapshot } from "../../state/use-composer-drafts";

import {
  buildComposerSlashCommandItems,
  useComposerCommandMenu,
} from "./use-composer-command-menu";
import { useUsagePanelLayout } from "./useUsagePanelLayout.fork";

export function testThreadUsageMenu() {
  it("waits for the reopened report's layout and dismisses only once with a retained image", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const dismiss = vi.fn();
    const open = () =>
      createThreadUsageRequest(
        { label: "usage", run: () => Effect.die("layout must not start a read") },
        EnvironmentId.make("local"),
        ThreadId.make("draft"),
      );
    const first = open();
    const second = open();
    const overlay = { current: { getBoundingClientRect: () => ({ height: 117 }) } };
    const panel = { current: { getBoundingClientRect: () => ({ height: 57 }) } };
    const measured = createRef<ReturnType<typeof useUsagePanelLayout>>();
    function Probe({ request, keyboard }: { request: typeof first | null; keyboard: number }) {
      const current = useUsagePanelLayout(
        request !== null,
        request,
        overlay,
        panel,
        {
          screenHeight: 375,
          headerHeight: 44,
          keyboardHeight: keyboard,
          composerHeight: 60,
          gap: 12,
        },
        dismiss,
      );
      useImperativeHandle(measured, () => current, [current]);
      return null;
    }
    const root = createRoot(document.createElement("div"));
    const show = (request: typeof first | null, keyboard = 190) =>
      act(async () => root.render(<Probe request={request} keyboard={keyboard} />));
    try {
      await show(first);
      expect(measured.current?.layout.fits).toBe(true);
      expect(dismiss).not.toHaveBeenCalled();
      await show(null);
      // The native overlay is not measurable yet. The estimated 60 must not
      // spend the single opening decision before the layout event arrives.
      overlay.current = { getBoundingClientRect: () => ({ height: 0 }) };
      await show(second);
      expect(dismiss).not.toHaveBeenCalled();
      overlay.current = { getBoundingClientRect: () => ({ height: 203 }) };
      await act(async () => measured.current?.measurePanel());
      expect(measured.current?.layout.fits).toBe(false);
      expect(dismiss).toHaveBeenCalledOnce();
      await show(second, 0);
      expect(measured.current?.layout.fits).toBe(true);
      await show(second);
      expect(measured.current?.layout.fits).toBe(false);
      expect(dismiss).toHaveBeenCalledOnce();
    } finally {
      await act(async () => root.unmount());
    }
  });

  it("lists one local command alongside provider /usage and reserves its name on older hosts", () => {
    const items = buildComposerSlashCommandItems({
      query: "usage",
      atMessageStart: true,
      hasThread: true,
      offersThreadUsage: true,
      selectedProviderStatus: {
        driver: ProviderDriverKind.make("codex"),
        slashCommands: [{ name: "usage" }, { name: "thread-usage" }],
      },
    });
    expect(items.map((item) => [item.label, item.type])).toEqual([
      ["/thread-usage", "slash-command"],
      ["/usage", "provider-slash-command"],
    ]);
  });

  it("removes just the selected command, refuses stale taps", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const text = "Keep these notes /thread-u";
    const onChangeDraftMessage = vi.fn();
    const open = vi.fn();
    const menu = createRef<ReturnType<typeof useComposerCommandMenu>>();
    function Probe() {
      const current = useComposerCommandMenu({
        draftMessage: text,
        ownerKey: "draft",
        environmentId: null,
        projectCwd: null,
        selectedProviderStatus: null,
        hasThread: true,
        hasCompactableConversation: false,
        onOpenModelPicker: vi.fn(),
        onThreadUsage: open,
        onChangeDraftMessage,
      });
      useImperativeHandle(menu, () => current, [current]);
      return null;
    }
    const container = document.createElement("div");
    const root = createRoot(container);
    try {
      await act(async () => root.render(<Probe />));
      const item = menu.current?.items.find((entry) => entry.id === "cmd:thread-usage");
      if (!item) throw new Error("Missing thread usage command");
      vi.mocked(getComposerDraftSnapshot).mockReturnValue({ text: text + "!", attachments: [] });
      await act(async () => menu.current?.onSelect(item));
      expect(open).not.toHaveBeenCalled();
      expect(onChangeDraftMessage).not.toHaveBeenCalled();
      vi.mocked(getComposerDraftSnapshot).mockReturnValue({ text, attachments: [] });
      await act(async () => menu.current?.onSelect(item));
      expect(onChangeDraftMessage).toHaveBeenCalledWith("Keep these notes ");
      expect(open).toHaveBeenCalledOnce();
    } finally {
      await act(async () => root.unmount());
    }
  });
}
