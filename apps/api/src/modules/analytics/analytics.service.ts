import { prisma } from '../../shared/persistence/prisma.js';

export class AnalyticsService {
  recordView(profileId: string, investorId: string) {
    // The DB-side hourly de-dupe is enforced by the UNIQUE constraint on
    // (profile_id, investor_id, date_trunc('hour', viewed_at)).
    return prisma.viewEvent.create({ data: { profileId, investorId } }).catch(() => null);
  }

  async stats(profileId: string) {
    const total = await prisma.viewEvent.count({ where: { profileId } });
    const uniqueInvestors = await prisma.viewEvent.groupBy({
      by: ['investorId'],
      where: { profileId },
    });
    // Null-Object guard for low cohort (NFR §C3)
    const investors = uniqueInvestors.length;
    return {
      totalViews: total,
      uniqueInvestors: investors < 5 ? '<5' : investors,
    };
  }
}

export const analyticsService = new AnalyticsService();
