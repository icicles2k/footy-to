import { ChannelType, PermissionFlagsBits, type Guild, type GuildBasedChannel, type TextChannel, type NewsChannel } from 'discord.js';
import { prisma } from '../database/prisma.js';

type LockableChannel = TextChannel | NewsChannel;

export function isLockable(channel: GuildBasedChannel | null | undefined): channel is LockableChannel {
  return !!channel && (channel.type === ChannelType.GuildText || channel.type === ChannelType.GuildAnnouncement);
}

type LockResult = 'locked' | 'already' | 'unavailable' | 'failed';
type UnlockResult = 'unlocked' | 'not-locked' | 'failed';

export async function lockChannel(guild: Guild, channel: LockableChannel, locked_by: string, reason: string): Promise<LockResult> {
  if (await prisma.channelLock.findUnique({ where: { channel_id: channel.id } })) return 'already';

  const everyone = guild.roles.everyone;

  if (!channel.permissionsFor(everyone).has(PermissionFlagsBits.SendMessages)) return 'already';
  if (!channel.manageable) return 'unavailable';

  const overwrite = channel.permissionOverwrites.cache.get(everyone.id);
  const previous = overwrite?.allow.has(PermissionFlagsBits.SendMessages) ? 'allow' : 'neutral';

  try {
    await channel.permissionOverwrites.edit(everyone, { SendMessages: false }, { reason });
  } catch {
    return 'failed';
  }
  await prisma.channelLock.create({ data: { channel_id: channel.id, guild_id: guild.id, previous, locked_by } });

  return 'locked';
}

export async function unlockChannel(guild: Guild, channel: LockableChannel, reason: string): Promise<UnlockResult> {
  const lock = await prisma.channelLock.findUnique({ where: { channel_id: channel.id } });
  if (!lock) return 'not-locked';

  try {
    await channel.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: lock.previous === 'allow' ? true : null }, { reason });
  } catch {
    return 'failed';
  }

  await prisma.channelLock.delete({ where: { channel_id: channel.id } }).catch(() => undefined);
  
  return 'unlocked';
}

export async function lockedChannelIds(guild_id: string): Promise<string[]> {
  const rows = await prisma.channelLock.findMany({ where: { guild_id }, select: { channel_id: true } });

  return rows.map((row) => row.channel_id);
}

export async function forgetLock(channel_id: string): Promise<void> {
  await prisma.channelLock.deleteMany({ where: { channel_id } });
}