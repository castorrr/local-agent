export interface AuthSession {
  userId: string | null;
  token: string | null;
}

export function isAuthenticated(auth: AuthSession): boolean {
  return Boolean(auth.userId && auth.token);
}
