import { create } from 'zustand';
import type { AuthUser } from '@real-estate/shared';

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  authChecked: boolean;
  setSession: (user: AuthUser, accessToken: string) => void;
  setAccessToken: (accessToken: string | null) => void;
  setAuthChecked: (checked: boolean) => void;
  clearSession: () => void;
  hasPermission: (permission: string) => boolean;
  hasRole: (roles: string | string[]) => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  isAuthenticated: false,
  authChecked: false,
  setSession: (user, accessToken) =>
    set({
      user,
      accessToken,
      isAuthenticated: true,
      authChecked: true,
    }),
  setAccessToken: (accessToken) => set({ accessToken }),
  setAuthChecked: (authChecked) => set({ authChecked }),
  clearSession: () =>
    set({
      user: null,
      accessToken: null,
      isAuthenticated: false,
      authChecked: true,
    }),
  hasPermission: (permission) => {
    const user = get().user;
    if (!user) return false;
    if (user.role === 'super_admin') return true;
    return user.permissions.includes(permission);
  },
  hasRole: (roles) => {
    const user = get().user;
    if (!user) return false;
    const list = Array.isArray(roles) ? roles : [roles];
    return list.includes(user.role);
  },
}));
