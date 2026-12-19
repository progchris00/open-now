/**
 * The customer's pilot area (S1-09.2), remembered on this device.
 * Hydration is manual (useAreaReady) so the server render and the first
 * browser render agree.
 */
import { useEffect, useState } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type AreaState = {
  areaId: number | null;
  setArea: (areaId: number | null) => void;
};

export const useAreaStore = create<AreaState>()(
  persist(
    (set) => ({
      areaId: null,
      setArea: (areaId) => set({ areaId }),
    }),
    {
      name: "openow-area",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ areaId: state.areaId }),
      skipHydration: true,
    },
  ),
);

/** True once the remembered area has been read from this device. */
export function useAreaReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void Promise.resolve(useAreaStore.persist.rehydrate()).then(() => setReady(true));
  }, []);
  return ready;
}
