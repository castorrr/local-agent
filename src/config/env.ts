import { homedir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';

const envSchema = z.object({
  LOCAL_AGENT_API_URL: z.string().url().optional(),
  LOCAL_AGENT_DATA_DIR: z.string().optional(),
  LOCAL_AGENT_LOG_LEVEL: z.string().default('info'),
  LOCAL_AGENT_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(5000),
  LOCAL_AGENT_HEARTBEAT_INTERVAL_MS: z.coerce.number().int().positive().default(60000),
  LOCAL_AGENT_IDLE_TIMEOUT_MS: z.coerce.number().int().positive().default(600000),
  LOCAL_AGENT_SYNC_INTERVAL_MS: z.coerce.number().int().positive().default(15000),
  LOCAL_AGENT_VERSION: z.string().default('0.1.0'),
});

export type AgentEnv = z.infer<typeof envSchema> & {
  dataDir: string;
};

export function loadEnv(env: NodeJS.ProcessEnv = process.env): AgentEnv {
  const parsed = envSchema.parse(env);

  return {
    ...parsed,
    dataDir:
      parsed.LOCAL_AGENT_DATA_DIR ??
      join(homedir(), '.local', 'share', 'ai-portfolio-agent'),
  };
}
