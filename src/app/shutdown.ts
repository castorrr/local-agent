import { type Logger } from 'pino';

export function registerShutdownHooks(
  logger: Logger,
  cleanup: () => Promise<void>,
): void {
  let shuttingDown = false;

  const handler = async (signal: NodeJS.Signals): Promise<void> => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    logger.info({ signal }, 'received shutdown signal');
    try {
      await cleanup();
    } finally {
      process.exit(0);
    }
  };

  process.once('SIGINT', () => {
    void handler('SIGINT');
  });
  process.once('SIGTERM', () => {
    void handler('SIGTERM');
  });
}
