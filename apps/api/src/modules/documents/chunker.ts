import { env } from '../../config/env.js';

export interface Chunk {
  index: number;
  page: number | null;
  content: string;
}

export interface IDocumentChunker {
  chunk(text: string, pages: { page: number; text: string }[], opts?: { tokens?: number; overlap?: number }): Chunk[];
}

/**
 * Lightweight recursive splitter. Token counts are *approximated* by 4-char
 * heuristic to avoid pulling a full tokenizer at this stage.
 */
export class RecursiveChunker implements IDocumentChunker {
  chunk(_text: string, pages: { page: number; text: string }[], opts: { tokens?: number; overlap?: number } = {}): Chunk[] {
    const target = (opts.tokens ?? env.DOC_CHUNK_TOKENS) * 4; // chars
    const overlap = (opts.overlap ?? env.DOC_CHUNK_OVERLAP) * 4;
    const out: Chunk[] = [];
    let idx = 0;
    for (const p of pages) {
      const paragraphs = p.text.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean);
      let buf = '';
      const flush = (page: number) => {
        if (!buf.trim()) return;
        out.push({ index: idx++, page, content: buf.trim() });
        buf = buf.slice(Math.max(0, buf.length - overlap));
      };
      for (const para of paragraphs) {
        if ((buf + '\n\n' + para).length <= target) {
          buf = buf ? buf + '\n\n' + para : para;
        } else {
          flush(p.page);
          buf = para;
        }
      }
      flush(p.page);
    }
    return out.slice(0, env.DOC_MAX_CHUNKS_PER_DOC);
  }
}

export const chunker = new RecursiveChunker();
