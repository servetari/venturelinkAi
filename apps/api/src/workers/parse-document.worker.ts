import { Worker } from 'bullmq';
import { getRedis } from '../shared/queue/redis.js';
import { QueueNames, queueRegistry } from '../shared/queue/queues.js';
import { logger } from '../shared/http/logger.js';
import { prisma } from '../shared/persistence/prisma.js';
import { fileStore, buckets } from '../shared/storage/file-store.js';
import { decrypt } from '../shared/crypto/envelope.js';
import { DocumentParserFactory } from '../modules/documents/parsers/factory.js';
import { chunker } from '../modules/documents/chunker.js';
import { eventBus } from '../shared/events/event-bus.js';

/**
 * Runs the DocumentParsingPipeline: load → parse → chunk → persist → emit.
 * On empty PDF text falls through to OcrParser (chain of responsibility).
 */
export function startParseDocumentWorker(): Worker {
  return new Worker(
    QueueNames.ParseDoc,
    async (job) => {
      const { documentId } = job.data as { documentId: string };
      const doc = await prisma.founderDocument.findUnique({ where: { id: documentId } });
      if (!doc) throw new Error('document not found');

      try {
        await prisma.founderDocument.update({ where: { id: documentId }, data: { status: 'PARSING' } });

        const ct = await fileStore.get(buckets.docs, doc.objectKey);
        const buf = decrypt({
          ciphertext: ct,
          iv: Buffer.from(doc.iv),
          authTag: Buffer.from(doc.authTag),
          wrappedDek: Buffer.from(doc.wrappedDek),
        });

        let parser = DocumentParserFactory.forMime(doc.mime);
        let parsed = await parser.parse(buf);
        if (doc.mime === 'application/pdf' && parsed.text.trim().length < 40) {
          logger.info({ documentId }, 'pdf empty; falling back to OCR');
          parser = DocumentParserFactory.ocrFallback();
          parsed = await parser.parse(buf);
        }

        const chunks = chunker.chunk(parsed.text, parsed.pages);
        await prisma.$transaction(async (tx) => {
          await tx.documentChunk.deleteMany({ where: { documentId } });
          for (const c of chunks) {
            await tx.documentChunk.create({
              data: {
                documentId,
                chunkIndex: c.index,
                page: c.page,
                content: c.content,
              },
            });
          }
          await tx.founderDocument.update({
            where: { id: documentId },
            data: {
              status: 'PARSED',
              parsedAt: new Date(),
              pages: parsed.pages.length,
            },
          });
        });
        await eventBus.publish('document.parsed', { documentId, profileId: doc.profileId });
        await queueRegistry.get(QueueNames.EmbedDoc).add('embed-document', { documentId });
        await queueRegistry
          .get(QueueNames.ExtractKnownFacts)
          .add('extract-known-facts', { profileId: doc.profileId });
        logger.info({ documentId, chunks: chunks.length }, 'parse-document done');
      } catch (err) {
        logger.error({ err, documentId }, 'parse-document failed');
        await prisma.founderDocument.update({
          where: { id: documentId },
          data: { status: 'FAILED', error: (err as Error).message },
        });
        await eventBus.publish('document.failed', { documentId });
        throw err;
      }
    },
    { connection: getRedis() },
  );
}
