import { prisma } from '../../shared/persistence/prisma.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../shared/errors/index.js';
import { encrypt, decrypt, sha256 } from '../../shared/crypto/envelope.js';
import { fileStore, buckets, buildObjectKey } from '../../shared/storage/file-store.js';
import { wsHub } from '../../shared/ws/hub.js';
import { eventBus } from '../../shared/events/event-bus.js';
import { notificationService } from '../notification/notification.service.js';

interface ThreadParties {
  thread: {
    id: string;
    profileId: string;
    investorId: string;
    status: string;
    ndaSigned: boolean;
  };
  founderUserId: string;
  investorUserId: string;
}

export class DmService {
  /** Load a thread plus the founder/investor user ids, asserting participation. */
  private async loadParties(threadId: string, userId: string): Promise<ThreadParties> {
    const t = await prisma.dmThread.findUnique({
      where: { id: threadId },
      include: {
        profile: { select: { ownerId: true } },
        investor: { select: { userId: true } },
      },
    });
    if (!t) throw new NotFoundError('thread not found');
    const founderUserId = t.profile.ownerId;
    const investorUserId = t.investor.userId;
    if (userId !== founderUserId && userId !== investorUserId) {
      throw new ForbiddenError('not a participant');
    }
    return {
      thread: {
        id: t.id,
        profileId: t.profileId,
        investorId: t.investorId,
        status: t.status,
        ndaSigned: t.ndaSigned,
      },
      founderUserId,
      investorUserId,
    };
  }

  async openThread(profileId: string, investorId: string) {
    const existing = await prisma.dmThread.findUnique({
      where: { profileId_investorId: { profileId, investorId } },
    });
    if (existing) return existing;
    const created = await prisma.dmThread.create({ data: { profileId, investorId } });
    await eventBus.publish('dm.opened', { threadId: created.id, profileId, investorId });
    return created;
  }

  async signNda(threadId: string, userId: string) {
    const thread = await prisma.dmThread.findUnique({
      where: { id: threadId },
      include: { profile: true, investor: true },
    });
    if (!thread) throw new NotFoundError('thread not found');
    if (thread.profile.ownerId !== userId && thread.investor.userId !== userId)
      throw new ForbiddenError('not a participant');
    return prisma.dmThread.update({
      where: { id: threadId },
      data: { ndaSigned: true, ndaSignedAt: new Date() },
    });
  }

  /** Full thread payload for the thread page — includes data room contents. */
  async getThread(threadId: string, userId: string) {
    const t = await prisma.dmThread.findUnique({
      where: { id: threadId },
      include: {
        profile: { select: { id: true, sector: true, stage: true, problem: true, ownerId: true } },
        investor: { select: { id: true, companyName: true, userId: true } },
        files: {
          orderBy: { uploadedAt: 'desc' },
          select: { id: true, threadId: true, name: true, sizeBytes: true, uploadedAt: true },
        },
      },
    });
    if (!t) throw new NotFoundError('thread not found');
    if (t.profile.ownerId !== userId && t.investor.userId !== userId) {
      throw new ForbiddenError('not a participant');
    }
    // Founder onboarding documents are only exposed once the founder accepts.
    const founderDocs =
      t.status === 'ACCEPTED'
        ? await prisma.founderDocument.findMany({
            where: { profileId: t.profileId },
            orderBy: { uploadedAt: 'desc' },
            select: { id: true, name: true, mime: true, sizeBytes: true, status: true, uploadedAt: true },
          })
        : [];
    return { ...t, founderDocs };
  }

  async sendMessage(threadId: string, senderId: string, body: string) {
    const { thread, founderUserId, investorUserId } = await this.loadParties(threadId, senderId);
    if (thread.status === 'REJECTED' || thread.status === 'CLOSED') {
      throw new ForbiddenError('this conversation is closed');
    }
    const senderIsInvestor = senderId === investorUserId;
    if (senderIsInvestor && !thread.ndaSigned) {
      throw new ForbiddenError('sign the NDA before messaging');
    }
    if (!senderIsInvestor && thread.status === 'PENDING') {
      throw new ForbiddenError('accept the request before replying');
    }

    const priorCount = await prisma.dmMessage.count({ where: { threadId } });
    const msg = await prisma.dmMessage.create({ data: { threadId, senderId, body } });
    wsHub.emitToThread(threadId, 'dm:message', {
      id: msg.id,
      threadId,
      senderId,
      body,
      sentAt: msg.sentAt,
    });

    const preview = body.length > 140 ? `${body.slice(0, 140)}…` : body;
    if (priorCount === 0 && senderIsInvestor) {
      await notificationService.create({
        userId: founderUserId,
        type: 'dm.request',
        title: 'New message request',
        body: preview,
        link: `/founder/dm/${threadId}`,
        threadId,
      });
    } else {
      const recipientId = senderIsInvestor ? founderUserId : investorUserId;
      const recipientIsFounder = recipientId === founderUserId;
      await notificationService.create({
        userId: recipientId,
        type: 'dm.message',
        title: 'New message',
        body: preview,
        link: recipientIsFounder ? `/founder/dm/${threadId}` : `/investor/dm/${threadId}`,
        threadId,
      });
    }
    return msg;
  }

  listMessages(threadId: string) {
    return prisma.dmMessage.findMany({ where: { threadId }, orderBy: { sentAt: 'asc' } });
  }

  /** Founder accepts or rejects an investor's message request. */
  async respondToRequest(threadId: string, founderUserId: string, accept: boolean) {
    const { thread, founderUserId: ownerUserId, investorUserId } = await this.loadParties(
      threadId,
      founderUserId,
    );
    if (founderUserId !== ownerUserId) {
      throw new ForbiddenError('only the founder may respond to a request');
    }
    if (thread.status !== 'PENDING') {
      throw new ValidationError('this request has already been handled');
    }
    const updated = await prisma.dmThread.update({
      where: { id: threadId },
      data: { status: accept ? 'ACCEPTED' : 'REJECTED', respondedAt: new Date() },
    });
    wsHub.emitToThread(threadId, 'dm:status', { threadId, status: updated.status });
    await notificationService.create({
      userId: investorUserId,
      type: accept ? 'dm.accepted' : 'dm.rejected',
      title: accept ? 'Message request accepted' : 'Message request declined',
      link: `/investor/dm/${threadId}`,
      threadId,
    });
    return updated;
  }

  /** Either participant may close an active conversation. */
  async closeThread(threadId: string, userId: string) {
    const t = await prisma.dmThread.findUnique({
      where: { id: threadId },
      include: {
        profile: { select: { id: true, ownerId: true, state: true } },
        investor: { select: { userId: true } },
      },
    });
    if (!t) throw new NotFoundError('thread not found');
    const founderUserId = t.profile.ownerId;
    const investorUserId = t.investor.userId;
    if (userId !== founderUserId && userId !== investorUserId) {
      throw new ForbiddenError('not a participant');
    }
    if (t.status === 'REJECTED' || t.status === 'CLOSED') {
      throw new ValidationError('this conversation is already closed');
    }
    const updated = await prisma.dmThread.update({
      where: { id: threadId },
      data: { status: 'CLOSED' },
    });
    wsHub.emitToThread(threadId, 'dm:status', { threadId, status: updated.status });

    const otherUserId = userId === founderUserId ? investorUserId : founderUserId;
    // A confirmed deal pulled the profile off-market — when the thread closes,
    // the founder should decide whether to put the listing back up.
    const founderNeedsRelist =
      t.founderConfirmed && t.investorConfirmed && t.profile.state === 'NEGOTIATION';

    if (!(otherUserId === founderUserId && founderNeedsRelist)) {
      const otherIsFounder = otherUserId === founderUserId;
      await notificationService.create({
        userId: otherUserId,
        type: 'dm.closed',
        title: 'Conversation closed',
        link: otherIsFounder ? `/founder/dm/${threadId}` : `/investor/dm/${threadId}`,
        threadId,
      });
    }
    if (founderNeedsRelist) {
      await notificationService.create({
        userId: founderUserId,
        type: 'dm.relistPrompt',
        title: 'Relist your profile?',
        link: `/founder/profile/${t.profileId}`,
        threadId,
      });
    }
    return updated;
  }

  /**
   * Mutual deal confirmation. The first party's confirm raises a request to the
   * other; once both sides confirm, the profile leaves the public listing.
   * `confirm: false` declines/retracts and resets both flags.
   */
  async confirmDeal(threadId: string, userId: string, confirm: boolean) {
    const t = await prisma.dmThread.findUnique({
      where: { id: threadId },
      include: {
        profile: { select: { id: true, ownerId: true, state: true } },
        investor: { select: { userId: true } },
      },
    });
    if (!t) throw new NotFoundError('thread not found');
    const founderUserId = t.profile.ownerId;
    const investorUserId = t.investor.userId;
    if (userId !== founderUserId && userId !== investorUserId) {
      throw new ForbiddenError('not a participant');
    }
    if (t.status !== 'ACCEPTED') {
      throw new ValidationError('the deal can only be confirmed on an active conversation');
    }
    if (t.founderConfirmed && t.investorConfirmed) {
      throw new ValidationError('the deal is already confirmed');
    }

    const isFounder = userId === founderUserId;
    const otherUserId = isFounder ? investorUserId : founderUserId;
    const otherIsFounder = otherUserId === founderUserId;
    const otherLink = otherIsFounder ? `/founder/dm/${threadId}` : `/investor/dm/${threadId}`;

    if (!confirm) {
      const updated = await prisma.dmThread.update({
        where: { id: threadId },
        data: { founderConfirmed: false, investorConfirmed: false },
      });
      wsHub.emitToThread(threadId, 'dm:status', { threadId, status: updated.status });
      await notificationService.create({
        userId: otherUserId,
        type: 'dm.dealDeclined',
        title: 'Deal confirmation declined',
        link: otherLink,
        threadId,
      });
      return updated;
    }

    const founderConfirmed = isFounder ? true : t.founderConfirmed;
    const investorConfirmed = isFounder ? t.investorConfirmed : true;
    const bothConfirmed = founderConfirmed && investorConfirmed;

    const updated = await prisma.dmThread.update({
      where: { id: threadId },
      data: { founderConfirmed, investorConfirmed },
    });
    wsHub.emitToThread(threadId, 'dm:status', { threadId, status: updated.status });

    if (bothConfirmed) {
      if (t.profile.state === 'PUBLISHED') {
        await prisma.startupProfile.update({
          where: { id: t.profileId },
          data: { state: 'NEGOTIATION' },
        });
      }
      await notificationService.create({
        userId: founderUserId,
        type: 'dm.dealConfirmed',
        title: 'Deal confirmed',
        link: `/founder/dm/${threadId}`,
        threadId,
      });
      await notificationService.create({
        userId: investorUserId,
        type: 'dm.dealConfirmed',
        title: 'Deal confirmed',
        link: `/investor/dm/${threadId}`,
        threadId,
      });
    } else {
      await notificationService.create({
        userId: otherUserId,
        type: 'dm.dealRequest',
        title: 'Deal confirmation requested',
        link: otherLink,
        threadId,
      });
    }
    return updated;
  }

  async uploadFile(
    threadId: string,
    userId: string,
    name: string,
    body: Buffer,
  ): Promise<{ id: string }> {
    const { thread } = await this.loadParties(threadId, userId);
    if (thread.status !== 'ACCEPTED') throw new ForbiddenError('thread is not accepted yet');

    const env = encrypt(body);
    const key = buildObjectKey(threadId, name);
    await fileStore.put(buckets.dataroom, key, env.ciphertext, 'application/octet-stream');
    const row = await prisma.dataRoomFile.create({
      data: {
        threadId,
        name,
        sizeBytes: BigInt(body.length),
        sha256: sha256(body),
        objectKey: key,
        wrappedDek: env.wrappedDek,
        iv: env.iv,
        authTag: env.authTag,
      },
    });
    wsHub.emitToThread(threadId, 'dm:file', { threadId, fileId: row.id });
    return { id: row.id };
  }

  /** Decrypt a data room file for download (participants, accepted threads only). */
  async downloadDataRoomFile(threadId: string, fileId: string, userId: string) {
    const { thread } = await this.loadParties(threadId, userId);
    if (thread.status !== 'ACCEPTED') throw new ForbiddenError('thread is not accepted yet');
    const file = await prisma.dataRoomFile.findUnique({ where: { id: fileId } });
    if (!file || file.threadId !== threadId) throw new NotFoundError('file not found');
    const ciphertext = await fileStore.get(buckets.dataroom, file.objectKey);
    const plaintext = decrypt({
      ciphertext,
      iv: file.iv,
      authTag: file.authTag,
      wrappedDek: file.wrappedDek,
    });
    return { name: file.name, mime: 'application/octet-stream', body: plaintext };
  }

  /** Decrypt a founder onboarding document for download via the data room. */
  async downloadFounderDoc(threadId: string, docId: string, userId: string) {
    const { thread } = await this.loadParties(threadId, userId);
    if (thread.status !== 'ACCEPTED') throw new ForbiddenError('thread is not accepted yet');
    const doc = await prisma.founderDocument.findUnique({ where: { id: docId } });
    if (!doc || doc.profileId !== thread.profileId) throw new NotFoundError('document not found');
    const ciphertext = await fileStore.get(buckets.docs, doc.objectKey);
    const plaintext = decrypt({
      ciphertext,
      iv: doc.iv,
      authTag: doc.authTag,
      wrappedDek: doc.wrappedDek,
    });
    return { name: doc.name, mime: doc.mime, body: plaintext };
  }
}

export const dmService = new DmService();
