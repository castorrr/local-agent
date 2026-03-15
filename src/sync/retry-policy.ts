export class RetryPolicy {
  public constructor(
    private readonly baseDelayMs = 1000,
    private readonly maxDelayMs = 300000,
  ) {}

  public getDelayMs(attempt: number): number {
    return Math.min(this.baseDelayMs * 2 ** attempt, this.maxDelayMs);
  }
}
