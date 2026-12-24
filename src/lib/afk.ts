import type { AfkStatus } from '../generated/prisma/client.js';
import { prisma } from './database/prisma.js';

export const MAX_AFK_REASON = 100;

const cache = new Map<string, AfkStatus>();

const key = (guildId: string, userId: string) => `${guildId}:${userId}`;

export async function loadAfk(): Promise<void> {
  cache.clear();

  for (const status of await prisma.afkStatus.findMany()) cache.set(key(status.guild_id, status.user_id), status);
}

export function getAfk(guild_id: string, user_id: string): AfkStatus | undefined {
  return cache.get(key(guild_id, user_id));
}

export async function setAfk(guild_id: string, user_id: string, reason: string): Promise<AfkStatus> {
  const status = await prisma.afkStatus.upsert({
    where: { guild_id_user_id: { guild_id, user_id } },
    create: { guild_id, user_id, reason },
    update: { reason, created_at: new Date() }
  });

  cache.set(key(guild_id, user_id), status);

  return status;
}

export async function clearAfk(guild_id: string, user_id: string): Promise<void> {
  cache.delete(key(guild_id, user_id));

  await prisma.afkStatus.deleteMany({ where: { guild_id, user_id } });
}

export async function clearAllAfk(guild_id: string): Promise<number> {
  for (const [id, status] of cache) if (status.guild_id === guild_id) cache.delete(id);

  return (await prisma.afkStatus.deleteMany({ where: { guild_id } })).count;
}