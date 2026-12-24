import { Prisma, type Infraction, type Source, type Punishment } from '../../generated/prisma/client.js';
import { prisma } from '../database/prisma.js';
import { DAY, randomDigits } from '../utils.js';

interface CreateInfractionInput {
  guildId: string;
  type: Punishment;
  source?: Source;
  userId: string;
  moderatorId: string;
  reason: string;
  description?: string;
  content?: string;
  durationMs?: number;
  endsAt?: Date;
  expiresAt?: Date | null;
}

export async function createInfraction(input: CreateInfractionInput): Promise<Infraction> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.infraction.create({
        data: {
          id: randomDigits(19),
          guild_id: input.guildId,
          type: input.type,
          source: input.source ?? 'MANUAL',
          user_id: input.userId,
          moderator_id: input.moderatorId,
          reason: input.reason,
          content: input.content,
          description: input.description,
          duration: input.durationMs === undefined ? undefined : BigInt(input.durationMs),
          ends_at: input.endsAt,
          expires_at: input.expiresAt ?? null
        }
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') continue;
      throw error;
    }
  }

  throw new Error('Failed to generate a uniqute infraction ID.');
}

function notExpired(): Prisma.InfractionWhereInput {
  return { OR: [{ expires_at: null }, { expires_at: { gt: new Date() } }] };
}

export function isExpired(infraction: Infraction): boolean {
  return infraction.expires_at !== null && infraction.expires_at.getTime() <= Date.now();
}

export function listInfractions(guild_id: string, user_id: string, includeExpired: boolean): Promise<Infraction[]> {
  return prisma.infraction.findMany({
    where: { guild_id, user_id, ...(includeExpired ? {} : notExpired()) },
    orderBy: { timestamp: 'asc' }
  });
}

export function findInfraction(guild_id: string, id: string): Promise<Infraction | null> {
  return prisma.infraction.findFirst({ where: { guild_id, id: id.trim() } });
}

export function updateReason(id: string, reason: string): Promise<Infraction> {
  return prisma.infraction.update({ where: { id }, data: { reason } });
}

export async function deleteInfraction(id: string): Promise<void> {
  await prisma.infraction.deleteMany({ where: { id } });
}

export async function deleteAllForUser(guild_id: string, user_id: string): Promise<number> {
  const result = await prisma.infraction.deleteMany({ where: { guild_id, user_id } });

  return result.count;
}

export function countActiveWarns(guild_id: string, user_id: string): Promise<number> {
  return prisma.infraction.count({ where: { guild_id, user_id, type: 'WARN', ...notExpired() } });
}

export function countRecentWarns(guild_id: string, user_id: string, windowMs: number): Promise<number> {
  return prisma.infraction.count({
    where: { guild_id, user_id, type: 'WARN', timestamp: { gte: new Date(Date.now() - windowMs) } }
  });
}

export function countAutomodTimeouts(guild_id: string, user_id: string, windowMs: number): Promise<number> {
  return prisma.infraction.count({
    where: { guild_id, user_id, type: 'MUTE', source: 'AUTOMOD', timestamp: { gte: new Date(Date.now() - windowMs) } }
  });
}

export async function markTimeoutsEnded(guild_id: string, user_id: string): Promise<void> {
  await prisma.infraction.updateMany({
    where: { guild_id, user_id, type: 'MUTE', end_notified: false },
    data: { end_notified: true }
  });
}

export async function purgeOldInfractions(retentionDays: number): Promise<number> {
  if (retentionDays <= 0) return 0;

  const cutoff = new Date(Date.now() - retentionDays * DAY);

  const result = await prisma.infraction.deleteMany({ where: { expires_at: { lt: cutoff } } });

  return result.count;
}

export function updateTimeoutLength(id: string, totalDurationMs: number, ends_at: Date): Promise<Infraction> {
  return prisma.infraction.update({
    where: { id },
    data: { duration: BigInt(totalDurationMs), ends_at, end_notified: false }
  });
}