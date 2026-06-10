import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../../shared/persistence/prisma.js';
import { encrypt, sha256 } from '../../shared/crypto/envelope.js';
import { fileStore, buckets, buildObjectKey } from '../../shared/storage/file-store.js';
import { queueRegistry, QueueNames } from '../../shared/queue/queues.js';
import { eventBus } from '../../shared/events/event-bus.js';
import { DocumentParserFactory } from './parsers/factory.js';
import { hybridRetriever } from './retrievers.js';
import { llm } from '../../shared/llm/factory.js';
import { promptBuilder } from '../chat/prompt-builder.js';
import { env } from '../../config/env.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../shared/errors/index.js';

export class DocumentIngestionService {
  async upload(profileId: string, file: { name: string; mime: string; body: Buffer }) {
    if (!DocumentParserFactory.supportedMimes().includes(file.mime)) {
      throw new ValidationError(`unsupported mime: ${file.mime}`);
    }
    if (file.body.length > env.DOC_MAX_FILE_MB * 1024 * 1024) {
      throw new ValidationError(`file > ${env.DOC_MAX_FILE_MB} MB`);
    }
    const cumulative = await prisma.founderDocument.aggregate({
      _sum: { sizeBytes: true },
      where: { profileId },
    });
    const used = Number(cumulative._sum.sizeBytes ?? 0n);
    if (used + file.body.length > env.DOC_MAX_PROFILE_MB * 1024 * 1024) {
      throw new ValidationError(`cumulative profile cap (${env.DOC_MAX_PROFILE_MB} MB) exceeded`);
    }

    const env_ = encrypt(file.body);
    const key = buildObjectKey(profileId, file.name);
    await fileStore.put(buckets.docs, key, env_.ciphertext, file.mime);

    const doc = await prisma.founderDocument.create({
      data: {
        id: uuidv4(),
        profileId,
        name: file.name,
        mime: file.mime,
        sizeBytes: BigInt(file.body.length),
        sha256: sha256(file.body),
        objectKey: key,
        wrappedDek: env_.wrappedDek,
        iv: env_.iv,
        authTag: env_.authTag,
        status: 'UPLOADED',
      },
    });

    await queueRegistry.get(QueueNames.ParseDoc).add('parse-document', { documentId: doc.id });
    await eventBus.publish('document.uploaded', { documentId: doc.id, profileId });
    return doc;
  }

  list(profileId: string) {
    return prisma.founderDocument.findMany({
      where: { profileId },
      orderBy: { uploadedAt: 'desc' },
    });
  }

  async remove(profileId: string, documentId: string) {
    const doc = await prisma.founderDocument.findUnique({ where: { id: documentId } });
    if (!doc) throw new NotFoundError('document not found');
    if (doc.profileId !== profileId) throw new ForbiddenError('not owner of document');
    try {
      await fileStore.remove(buckets.docs, doc.objectKey);
    } catch {
      // swallow — DB row removal is the source of truth.
    }
    await prisma.founderDocument.delete({ where: { id: documentId } });
  }

  async reparse(profileId: string, documentId: string) {
    const doc = await prisma.founderDocument.findUnique({ where: { id: documentId } });
    if (!doc || doc.profileId !== profileId) throw new NotFoundError('document not found');
    await prisma.founderDocument.update({
      where: { id: documentId },
      data: { status: 'UPLOADED', error: null, parsedAt: null, indexedAt: null },
    });
    await queueRegistry.get(QueueNames.ParseDoc).add('parse-document', { documentId });
  }

  extracted(profileId: string) {
    return prisma.knownFacts.findUnique({ where: { profileId } });
  }

  async patchAccepted(profileId: string, accepted: any) {
    return prisma.knownFacts.upsert({
      where: { profileId },
      create: { profileId, facts: {}, accepted },
      update: { accepted },
    });
  }
}

export class DocumentQAService {
  async search(profileId: string, q: string, k = env.DOC_RAG_TOP_K) {
    return hybridRetriever.retrieve(profileId, q, k);
  }
  async ask(profileId: string, question: string) {
    const hits = await hybridRetriever.retrieve(profileId, question, env.DOC_RAG_TOP_K);
    const prompt = promptBuilder.buildRagAnswerPrompt(
      hits.map((h) => ({ docId: h.documentId, page: h.page, content: h.content })),
      question,
    );
    const res = await llm.invoke({ messages: prompt });
    return {
      answer: res.content,
      citations: hits.map((h) => ({
        documentId: h.documentId,
        page: h.page,
        snippet: h.content.slice(0, 280),
        score: h.score,
      })),
    };
  }
}

export const documentIngestionService = new DocumentIngestionService();
export const documentQAService = new DocumentQAService();
