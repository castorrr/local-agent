import { type Logger } from 'pino';

import { type AgentEvent } from '../events/event-types.js';

export class ApiClient {
  public constructor(
    private readonly apiUrl: string | undefined,
    private readonly logger: Logger,
  ) {}

  public isConfigured(): boolean {
    return Boolean(this.apiUrl);
  }

  public async sendEvents(
    token: string,
    deviceId: string,
    events: AgentEvent[],
  ): Promise<void> {
    if (!this.apiUrl) {
      throw new Error('LOCAL_AGENT_API_URL is not configured');
    }

    const response = await fetch(`${this.apiUrl}/v1/agent/events`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        deviceId,
        events,
      }),
    });

    if (!response.ok) {
      const responseBody = await response.text();
      this.logger.warn(
        {
          status: response.status,
          body: responseBody,
        },
        'failed to sync events',
      );
      throw new Error(`failed to sync events (${response.status})`);
    }
  }
}
