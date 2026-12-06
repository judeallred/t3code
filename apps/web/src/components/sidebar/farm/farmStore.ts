import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { resolveStorage } from "~/lib/storage";
import { canPlacePlot, type FarmPlot, type FarmTheme } from "./farmModel";

interface FarmState {
  readonly open: boolean;
  readonly theme: FarmTheme;
  readonly setTheme: (theme: FarmTheme) => void;
  readonly plots: Readonly<Record<string, FarmPlot>>;
  readonly toggle: () => void;
  readonly replacePlots: (plots: Readonly<Record<string, FarmPlot>>) => void;
  readonly move: (key: string, x: number, y: number) => void;
}
export const useFarmStore = create<FarmState>()(
  persist(
    (set, get) => ({
      open: false,
      theme: "farm",
      setTheme: (theme) => set({ theme }),
      plots: {},
      toggle: () => set((state) => ({ open: !state.open })),
      replacePlots: (plots) => set({ plots }),
      move: (key, x, y) => {
        const state = get();
        const plot = state.plots[key];
        if (
          !plot ||
          (plot.x === x && plot.y === y) ||
          !canPlacePlot({ ...plot, x, y }, state.plots, key)
        )
          return;
        set({ plots: { ...state.plots, [key]: { ...plot, x, y } } });
      },
    }),
    {
      name: "t3code:thread-farm:v1",
      storage: createJSONStorage(() =>
        resolveStorage(typeof window === "undefined" ? undefined : window.localStorage),
      ),
    },
  ),
);

export const useFarmHoverStore = create<{
  readonly hovered: string | null;
  readonly sidebarHovered: string | null;
  readonly setSidebarHovered: (key: string | null) => void;
  readonly setHovered: (key: string | null) => void;
}>((set) => ({
  hovered: null,
  sidebarHovered: null,
  setSidebarHovered: (sidebarHovered) =>
    set((state) => (state.sidebarHovered === sidebarHovered ? state : { sidebarHovered })),
  setHovered: (hovered) => set((state) => (state.hovered === hovered ? state : { hovered })),
}));
