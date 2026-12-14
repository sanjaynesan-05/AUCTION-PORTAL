export type UserRole = 'admin' | 'presenter' | 'team';

export interface User {
  id: string;
  username: string;
  password: string;
  role: UserRole;
  /** For team logins: the franchise code (CSK, MI, ...) this device bids for */
  teamCode?: string;
}

/** The 10 franchises. Each one gets a login: username = code in lower case, password = code + "2027". */
export const TEAM_CODES = ['CSK', 'MI', 'RCB', 'KKR', 'SRH', 'DC', 'PBKS', 'RR', 'GT', 'LSG'] as const;

// Local-network game accounts. Change the passwords here before a game if you like.
export const mockUsers: User[] = [
  { id: 'admin', username: 'admin', password: 'admin123', role: 'admin' },
  { id: 'presenter', username: 'presenter', password: 'presenter123', role: 'presenter' },
  ...TEAM_CODES.map((code): User => ({
    id: `team-${code.toLowerCase()}`,
    username: code.toLowerCase(),
    password: `${code.toLowerCase()}2027`,
    role: 'team',
    teamCode: code,
  })),
];

/** Where each role lands after signing in. */
export const homeRoute = (user: User) =>
  user.role === 'admin' ? '/admin' : user.role === 'presenter' ? '/presenter' : '/team';

export default mockUsers;
