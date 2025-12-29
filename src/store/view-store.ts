import { create } from 'zustand';

export type ViewType = 'landing' | 'auth' | 'onboarding' | 'engine';

interface ViewStore {
  currentView: ViewType;
  setView: (view: ViewType) => void;
}

export const useViewStore = create<ViewStore>((set) => ({
  currentView: 'landing',
  setView: (view) => set({ currentView: view }),
}));

