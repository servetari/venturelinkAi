import { prisma } from '../../shared/persistence/prisma.js';
import { llm } from '../../shared/llm/factory.js';
import { env } from '../../config/env.js';

export interface RetrievedChunk {
  id: string;
  documentId: string;
  page: number | null;
  content: string;
  score: number;
}

export interface IDocumentRetriever {
  readonly name: string;
  retrieve(profileId: string, q: string, k: number): Promise<RetrievedChunk[]>;
}

export class KeywordRetriever implements IDocumentRetriever {
  readonly name = 'keyword';
  async retrieve(profileId: string, q: string, k: number): Promise<RetrievedChunk[]> {
    const rows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT c.id, c.document_id as "documentId", c.page, c.content,
              similarity(c.content, $1) as score
         FROM document_chunks c
         JOIN founder_documents d ON d.id = c.document_id
        WHERE d.profile_id = $2::uuid
        ORDER BY similarity(c.content, $1) DESC
        LIMIT $3`,
      q,
      profileId,
      k,
    );
    return rows.map((r) => ({
      id: r.id,
      documentId: r.documentId,
      page: r.page,
      content: r.content,
      score: Number(r.score),
    }));
  }
}

export class VectorRetriever implements IDocumentRetriever {
  readonly name = 'vector';
  async retrieve(profileId: string, q: string, k: number): Promise<RetrievedChunk[]> {
    const [vec] = await llm.embed(q);
    if (!vec) return [];
    const rows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT c.id, c.document_id as "documentId", c.page, c.content,
              1 - (c.embedding <=> $1::vector) as score
         FROM document_chunks c
         JOIN founder_documents d ON d.id = c.document_id
        WHERE d.profile_id = $2::uuid AND c.embedding IS NOT NULL
        ORDER BY c.embedding <=> $1::vector
        LIMIT $3`,
      `[${vec.join(',')}]`,
      profileId,
      k,
    );
    return rows.map((r) => ({
      id: r.id,
      documentId: r.documentId,
      page: r.page,
      content: r.content,
      score: Number(r.score),
    }));
  }
}

/** Reciprocal Rank Fusion (RRF) over keyword + vector. */
export class HybridRetriever implements IDocumentRetriever {
  readonly name = 'hybrid';
  constructor(
    private readonly keyword: IDocumentRetriever = new KeywordRetriever(),
    private readonly vector: IDocumentRetriever = new VectorRetriever(),
  ) {}
  async retrieve(profileId: string, q: string, k: number): Promise<RetrievedChunk[]> {
    const [kw, vec] = await Promise.all([
      this.keyword.retrieve(profileId, q, k * 2),
      this.vector.retrieve(profileId, q, k * 2),
    ]);
    const C = 60;
    const W = env.DOC_RAG_HYBRID_WEIGHT;
    const map = new Map<string, RetrievedChunk & { fused: number }>();
    kw.forEach((c, i) => {
      const fused = (1 - W) / (C + i + 1);
      map.set(c.id, { ...c, fused });
    });
    vec.forEach((c, i) => {
      const cur = map.get(c.id);
      const add = W / (C + i + 1);
      if (cur) {
        cur.fused += add;
        // Surface the vector cosine similarity as the displayed score — it's a
        // semantically meaningful 0–1 number, whereas pg_trgm similarity for
        // a short query against long chunks is tiny and misreads as "broken".
        cur.score = Math.max(0, c.score);
      } else {
        map.set(c.id, { ...c, score: Math.max(0, c.score), fused: add });
      }
    });
    return [...map.values()]
      .sort((a, b) => b.fused - a.fused)
      .slice(0, k)
      .map(({ fused: _f, ...rest }) => rest);
  }
}

export const hybridRetriever = new HybridRetriever();
