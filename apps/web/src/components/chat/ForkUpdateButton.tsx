import type { DesktopForkUpdateState } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { RefreshCwIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { toastManager } from "../ui/toast";

export function ForkUpdateButton() {
  const gt = useGT();
  const bridge = window.desktopBridge?.forkUpdate;
  const [state, setState] = useState<DesktopForkUpdateState | null>(null);
  const [requesting, setRequesting] = useState(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Follow the native update process across thread view mounts.
  useEffect(() => {
    if (!bridge) return;
    let disposed = false;
    const refresh = () => {
      void bridge
        .getState()
        .then((next) => {
          if (!disposed) setState(next);
        })
        .catch(() => {});
    };
    refresh();
    const timer = window.setInterval(refresh, 2000);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [bridge]);

  if (!bridge || !state?.enabled) return null;
  const ready = state.phase === "ready";
  const busy = requesting || state.phase === "building" || state.phase === "restarting";
  const label = ready ? gt`Restart T3 with updates` : gt`Update T3`;
  const tooltip =
    state.phase === "building"
      ? gt`Building T3. You can keep working.`
      : ready
        ? gt`Update ready. Restart when your threads are idle.`
        : gt`Update T3`;
  const update = async () => {
    setRequesting(true);
    try {
      const next = await (ready ? bridge.restart() : bridge.prepare());
      setState(next);
      if (next.message) {
        toastManager.add({
          type: "error",
          title: gt`T3 update could not continue`,
          description: next.message,
        });
      } else if (!ready) {
        toastManager.add({
          type: "info",
          title: gt`Building T3 update`,
          description: gt`Keep working. Click the T3 button again when the update is ready to restart.`,
        });
      }
    } catch (error) {
      toastManager.add({
        type: "error",
        title: gt`T3 update failed`,
        description: error instanceof Error ? error.message : String(error),
      });
    }
    setRequesting(false);
  };

  return (
    <span
      className="mr-1 inline-flex shrink-0 items-center gap-1 [-webkit-app-region:no-drag]"
      role="status"
    >
      <SharedTooltipTrigger label={state.message ?? tooltip} render={<span />}>
        <Button
          variant={ready ? "default" : "ghost-muted"}
          size="xs"
          aria-label={label}
          disabled={busy}
          onClick={() => {
            void update();
          }}
        >
          <RefreshCwIcon aria-hidden />
          {state.phase === "building" ? gt`Building…` : ready ? gt`Restart T3` : "t3"}
        </Button>
      </SharedTooltipTrigger>
      {state.phase === "error" ? (
        <span className="text-xs text-error-foreground">{gt`Update failed`}</span>
      ) : null}
    </span>
  );
}
