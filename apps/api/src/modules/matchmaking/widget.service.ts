import crypto from 'node:crypto';
import { prisma } from '../../shared/persistence/prisma.js';
import { ConflictError, NotFoundError } from '../../shared/errors/index.js';
import { notificationService } from '../notification/notification.service.js';

export interface WidgetLeadInput {
  founderName: string;
  email: string;
  company?: string;
  pitch: string;
}

export class WidgetService {
  async create(investorId: string, originAllowlist: string[] = []) {
    const keyId = `wgt_${crypto.randomBytes(8).toString('hex')}`;
    const rawSecret = crypto.randomBytes(24).toString('base64url');
    const keyHash = crypto.createHash('sha256').update(rawSecret).digest('hex');
    const widget = await prisma.widget.create({
      data: { investorId, keyId, keyHash, originAllowlist },
    });
    return { widget, secret: rawSecret };
  }

  async rotate(widgetId: string) {
    const w = await prisma.widget.findUnique({ where: { id: widgetId } });
    if (!w) throw new NotFoundError('widget not found');
    const rawSecret = crypto.randomBytes(24).toString('base64url');
    const keyHash = crypto.createHash('sha256').update(rawSecret).digest('hex');
    await prisma.widget.update({
      where: { id: widgetId },
      data: { keyHash, rotatedAt: new Date() },
    });
    return { secret: rawSecret };
  }

  /** Public widget metadata for the embedded intake form (no secrets). */
  async getPublicWidget(keyId: string) {
    const w = await prisma.widget.findUnique({
      where: { keyId },
      include: { investor: { select: { companyName: true } } },
    });
    if (!w) throw new NotFoundError('widget not found');
    return { keyId: w.keyId, investorCompany: w.investor.companyName };
  }

  /** Anonymous founder submits a pitch through an embedded widget. */
  async submitLead(keyId: string, data: WidgetLeadInput) {
    const w = await prisma.widget.findUnique({
      where: { keyId },
      include: { investor: { select: { id: true, userId: true } } },
    });
    if (!w) throw new NotFoundError('widget not found');
    const lead = await prisma.widgetLead.create({
      data: {
        widgetId: w.id,
        investorId: w.investorId,
        founderName: data.founderName,
        email: data.email,
        company: data.company ?? null,
        pitch: data.pitch,
      },
    });
    await notificationService.create({
      userId: w.investor.userId,
      type: 'widget.lead',
      title: 'New widget submission',
      body: data.company ? `${data.founderName} — ${data.company}` : data.founderName,
      link: '/investor/widget',
    });
    return { id: lead.id };
  }

  /** All widget submissions for an investor, newest first. */
  listLeads(investorId: string) {
    return prisma.widgetLead.findMany({
      where: { investorId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { widget: { select: { keyId: true } } },
    });
  }

  async claimDirectLead(profileId: string, widgetId: string, ttlDays = 90) {
    const w = await prisma.widget.findUnique({ where: { id: widgetId } });
    if (!w) throw new NotFoundError('widget not found');
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
    try {
      const dl = await prisma.directLead.create({
        data: { profileId, investorId: w.investorId, widgetId, expiresAt },
      });
      return dl;
    } catch {
      throw new ConflictError('profile already has a direct lead');
    }
  }
}

export const widgetService = new WidgetService();
