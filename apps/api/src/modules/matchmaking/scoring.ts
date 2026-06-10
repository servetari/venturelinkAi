import type { StartupProfile, InvestorAccount } from '@prisma/client';

/** GoF Strategy — all scoring strategies return a 0..1 score per profile. */
export interface IScoringStrategy {
  readonly name: string;
  score(profile: StartupProfile, investor: InvestorAccount): number;
}

export class RuleBasedScoring implements IScoringStrategy {
  readonly name = 'rule';
  score(profile: StartupProfile, investor: InvestorAccount): number {
    let s = 0;
    if (profile.sector && investor.sectors.includes(profile.sector)) s += 0.5;
    if (profile.stage && investor.stages.includes(profile.stage)) s += 0.3;
    if (profile.state === 'PUBLISHED') s += 0.2;
    return Math.min(1, s);
  }
}

export class EmbeddingScoring implements IScoringStrategy {
  readonly name = 'embed';
  constructor(private readonly cosine: (profileId: string) => Promise<number>) {}
  // Note: invoked from a service that already resolved cosine sim via SQL,
  // so this strategy just maps the raw similarity into a score.
  score(_profile: StartupProfile, _investor: InvestorAccount): number {
    return 0; // Unused in the synchronous path; see matchmaking.service.ts
  }
}

export class HybridScoring implements IScoringStrategy {
  readonly name = 'hybrid';
  constructor(
    private readonly rule: IScoringStrategy = new RuleBasedScoring(),
    private readonly weight = 0.5,
  ) {}
  score(profile: StartupProfile, investor: InvestorAccount): number {
    return this.rule.score(profile, investor) * (1 - this.weight);
  }
}
