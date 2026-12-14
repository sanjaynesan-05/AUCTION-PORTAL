import { createContext, useContext, useState, ReactNode } from 'react';
import { User, UserRole } from '../data/mockUsers';

interface RoleContextType {
  user: User | null;
  login: (user: User) => void;
  logout: () => void;
  username: string;
  role: UserRole | null;
}

const STORAGE_KEY = 'auction_user';

const RoleContext = createContext<RoleContextType | undefined>(undefined);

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

export const useRole = () => {
  const context = useContext(RoleContext);
  if (context === undefined) {
    throw new Error('useRole must be used within a RoleProvider');
  }
  return context;
};
