import { api } from './client';
import type { MatchListing, SemanticHit } from '@/types/api';

export interface MatchFilter {
  sector?: string;
  stage?: string;
  q?: string;
  limit?: number;
}

export const matchApi = {
  list(filter: MatchFilter = {}) {
    const params: Record<string, string | number> = {};
    if (filter.sector) params.sector = filter.sector;
    if (filter.stage) params.stage = filter.stage;
    if (filter.q) params.q = filter.q;
    if (filter.limit) params.limit = filter.limit;
    return api
      .get<{ matches: MatchListing[] }>('/api/match/matches', { params })
      .then((r) => r.data.matches);
  },
  semanticSearch(q: string) {
    return api
      .get<{ results: SemanticHit[] }>('/api/match/search', { params: { q } })
      .then((r) => r.data.results);
  },
};
