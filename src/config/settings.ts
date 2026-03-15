import { z } from 'zod';

import { type LocalDb } from '../storage/local-db.js';

export const settingsSchema = z.object({
  trackingEnabled: z.boolean().default(false),
  paused: z.boolean().default(false),
  syncEnabled: z.boolean().default(true),
  dryRun: z.boolean().default(false),
});

export type AgentSettings = z.infer<typeof settingsSchema>;

export const defaultSettings: AgentSettings = {
  trackingEnabled: false,
  paused: false,
  syncEnabled: true,
  dryRun: false,
};

export class SettingsStore {
  public constructor(private readonly db: LocalDb) {}

  public async load(): Promise<AgentSettings> {
    const raw = await this.db.readSettings();
    return settingsSchema.parse({ ...defaultSettings, ...raw });
  }

  public async save(settings: AgentSettings): Promise<void> {
    const parsed = settingsSchema.parse(settings);
    await this.db.writeSettings(parsed);
  }
}
