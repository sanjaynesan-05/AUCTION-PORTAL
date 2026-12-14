import { useState, type ReactNode } from 'react';
import type { User } from '../data/mockUsers';
import { RoleContext } from './useRole';

const STORAGE_KEY = 'auction_user';

export const RoleProvider = ({ children }: { children: ReactNode }) => {
  // Kept in sessionStorage so a page refresh doesn't log you out (cleared when the tab closes)
  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      return saved ? (JSON.parse(saved) as User) : null;
    } catch {
      return null;
    }
  });

  const login = (user: User) => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    setUser(user);
  };

  const logout = () => {
    sessionStorage.removeItem(STORAGE_KEY);
    setUser(null);
  };

  return (
    <RoleContext.Provider value={{
      user,
      login,
      logout,
      username: user?.username || '',
      role: user?.role || null
    }}>
      {children}
    </RoleContext.Provider>
  );
};
