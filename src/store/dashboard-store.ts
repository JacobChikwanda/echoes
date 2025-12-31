import { create } from 'zustand';

interface DashboardStore {
  activePersonaId: string | null;
  setActivePersonaId: (id: string | null) => void;
  circleDrawerOpen: boolean;
  setCircleDrawerOpen: (open: boolean) => void;
}

export const useDashboardStore = create<DashboardStore>((set) => ({
  activePersonaId: null,
  setActivePersonaId: (id) => set({ activePersonaId: id }),
  circleDrawerOpen: false,
  setCircleDrawerOpen: (open) => set({ circleDrawerOpen: open }),
}));

