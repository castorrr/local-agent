import { type LocalDb } from '../storage/local-db.js';

import { type AuthSession } from './session.js';

const emptyAuth: AuthSession = {
  userId: null,
  token: null,
};

export class TokenStore {
  public constructor(private readonly db: LocalDb) {}

  public async get(): Promise<AuthSession> {
    return (await this.db.readAuth()) ?? emptyAuth;
  }

  public async save(auth: AuthSession): Promise<void> {
    await this.db.writeAuth(auth);
  }
}
