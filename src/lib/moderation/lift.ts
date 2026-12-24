import type { Infraction } from '../../generated/prisma/client.js';
import type { Guild } from 'discord.js';
import { prisma } from '../database/prisma.js';
import { logger } from '../logging/logger.js';

type LiftResult = 'unmuted' | 'unbanned' | 'none' | 'failed';

export async function liftPunishment(guild: Guild, infraction: Infraction, reason: string): Promise<LiftResult> {
  try {
    if (infraction.type === 'MUTE') {
      const latest = await prisma.infraction.findFirst({
        where: { guild_id: guild.id, user_id: infraction.user_id, type: 'MUTE' },
        orderBy: { timestamp: 'desc' }
      });

      if (latest?.id !== infraction.id) return 'none';

      const member = await guild.members.fetch(infraction.user_id).catch(() => null);

      if (!member?.isCommunicationDisabled()) return 'none';

      await member.timeout(null, reason);

      return 'unmuted';
    }

    if (infraction.type === 'BAN') {
      const later = await prisma.infraction.findFirst({
        where: { guild_id: guild.id, user_id: infraction.user_id, type: 'UNBAN', timestamp: { gt: infraction.timestamp } }
      });

      if (later) return 'none';

      const ban = await guild.bans.fetch(infraction.user_id).catch(() => null);

      if (!ban) return 'none';

      await guild.bans.remove(infraction.user_id, reason);

      return 'unbanned';
    }
  } catch (error) {
    logger.warn(`Failed to lift the punishment for infraction ${infraction.id}:`, error);

    return 'failed';
  }

  return 'none';
}