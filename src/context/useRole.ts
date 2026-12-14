import { createContext, useContext } from 'react';
import type { User, UserRole } from '../data/mockUsers';

export interface RoleContextType {
  user: User | null;
  login: (user: User) => void;
  logout: () => void;
  username: string;
  role: UserRole | null;
}

export const RoleContext = createContext<RoleContextType | undefined>(undefined);

/** The signed-in user and their role. Must be used inside <RoleProvider>. */
export const useRole = () => {
  const context = useContext(RoleContext);
  if (context === undefined) {
    throw new Error('useRole must be used within a RoleProvider');
  }
  return context;
};
