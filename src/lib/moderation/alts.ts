import { prisma } from '../database/prisma.js';

const ordered = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);

export async function linkAlts(guild_id: string, a: string, b: string, moderator_id: string): Promise<boolean> {
  const [user_id, alt_id] = ordered(a, b);

  const existing = await prisma.altLink.findUnique({ where: { guild_id_user_id_alt_id: { guild_id, user_id, alt_id } } });

  if (existing) return false;

  await prisma.altLink.create({ data: { guild_id, user_id, alt_id, moderator_id } });

  return true;
}

export async function findAlts(guild_id: string, user_id: string): Promise<string[]> {
  const seen = new Set<string>([user_id]);

  let frontier = [user_id];

  while (frontier.length > 0) {
    const rows = await prisma.altLink.findMany({
      where: { guild_id, OR: [{ user_id: { in: frontier } }, { alt_id: { in: frontier } }] }
    });
    
    const next: string[] = [];

    for (const row of rows) {
      for (const id of [row.user_id, row.alt_id]) {
        if (!seen.has(id)) {
          seen.add(id);
          next.push(id);
        }
      }
    }

    frontier = next;
  }

  seen.delete(user_id);

  return [...seen];
}

export async function clearAlts(guild_id: string, user_id: string): Promise<number> {
  const result = await prisma.altLink.deleteMany({ where: { guild_id, OR: [{ user_id }, { alt_id: user_id }] } });
  
  return result.count;
}