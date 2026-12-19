import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface UserPreferencesState {
  defaultPageSize: number;
  compactTables: boolean;
  dateFormat: string;
  setDefaultPageSize: (size: number) => void;
  setCompactTables: (compact: boolean) => void;
  setDateFormat: (format: string) => void;
}

export const useUserPreferencesStore = create<UserPreferencesState>()(
  persist(
    (set) => ({
      defaultPageSize: 20,
      compactTables: false,
      dateFormat: 'PPP',
      setDefaultPageSize: (defaultPageSize) => set({ defaultPageSize }),
      setCompactTables: (compactTables) => set({ compactTables }),
      setDateFormat: (dateFormat) => set({ dateFormat }),
    }),
    {
      name: 're-user-preferences',
    },
  ),
);
