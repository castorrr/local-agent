export class IdleTimer {
  public constructor(private readonly timeoutMs: number) {}

  public isExpired(lastActivityAt: number, now: number): boolean {
    return now - lastActivityAt >= this.timeoutMs;
  }
}
