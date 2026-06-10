/**
 * GoF Strategy: context compaction strategies for long chat histories.
 * Returned `summary` is persisted as `chat_sessions.summary`.
 */
export interface ICompactionStrategy {
  readonly name: string;
  compact(history: { role: string; content: string }[]): {
    kept: { role: string; content: string }[];
    summary?: string;
  };
}

export class RollingWindowStrategy implements ICompactionStrategy {
  readonly name = 'rolling-window';
  constructor(private readonly keepTurns = 16) {}
  compact(history: { role: string; content: string }[]) {
    return { kept: history.slice(-this.keepTurns) };
  }
}

export class SummarizeOldStrategy implements ICompactionStrategy {
  readonly name = 'summarize-old';
  constructor(
    private readonly keepTurns = 12,
    private readonly summarize: (msgs: { role: string; content: string }[]) => Promise<string> = async (msgs) =>
      `Summary of ${msgs.length} earlier turns.`,
  ) {}
  compact(history: { role: string; content: string }[]) {
    if (history.length <= this.keepTurns) return { kept: history };
    const kept = history.slice(-this.keepTurns);
    // Producing the summary is async; the worker can call summarize() out-of-band
    // and persist via updateSummary(). For now return the rolling slice + marker.
    return { kept, summary: '__pending__' };
  }
}
