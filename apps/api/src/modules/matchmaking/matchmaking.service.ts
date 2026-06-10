import { prisma } from '../../shared/persistence/prisma.js';
import { HybridScoring, RuleBasedScoring } from './scoring.js';
import { llm } from '../../shared/llm/factory.js';
import { NotFoundError } from '../../shared/errors/index.js';

export interface MatchFilter {
  sector?: string;
  stage?: string;
  budgetMin?: number;
  budgetMax?: number;
  q?: string;
}

export interface RankedListing {
  profileId: string;
  score: number;
  problem: string | null;
  solution: string | null;
  sector: string | null;
  stage: string | null;
}

export class MatchmakingService {
  private scoring = new HybridScoring(new RuleBasedScoring(), 0.5);

  async listMatches(investorId: string, filter: MatchFilter, limit = 20): Promise<RankedListing[]> {
    const investor = await prisma.investorAccount.findUnique({ where: { id: investorId } });
    if (!investor) throw new NotFoundError('investor not found');

    const where: any = { state: 'PUBLISHED' };
    if (filter.sector) where.sector = filter.sector;
    if (filter.stage) where.stage = filter.stage;
    if (filter.q) where.OR = [{ problem: { contains: filter.q, mode: 'insensitive' } }];

    const profiles = await prisma.startupProfile.findMany({ where, take: limit * 2 });
    const ranked = profiles.map((p) => ({
      profileId: p.id,
      score: this.scoring.score(p, investor),
      problem: p.problem,
      solution: p.solution,
      sector: p.sector,
      stage: p.stage,
    }));
    ranked.sort((a, b) => b.score - a.score);
    return ranked.slice(0, limit);
  }

  async semanticSearch(query: string, limit = 20): Promise<{ profileId: string; score: number }[]> {
    const [vec] = await llm.embed(query);
    if (!vec) return [];
    // pgvector cosine similarity via raw SQL
    const rows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT id, 1 - (embedding <=> $1::vector) AS score
       FROM startup_profiles
       WHERE state = 'PUBLISHED' AND embedding IS NOT NULL
       ORDER BY embedding <=> $1::vector
       LIMIT $2`,
      `[${vec.join(',')}]`,
      limit,
    );
    return rows.map((r) => ({ profileId: r.id, score: Number(r.score) }));
  }
}

export const matchmakingService = new MatchmakingService();
