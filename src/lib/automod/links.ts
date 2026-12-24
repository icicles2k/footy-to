import type { PendingLink } from '../../generated/prisma/client.js';
import { prisma } from '../database/prisma.js';
import { randomCode } from '../utils.js';

const DOMAIN = /^(?=.{3,100}$)([a-z0-9-]+\.)+[a-z]{2,}$/;

export function normalizeDomain(input: string): string | null {
  const host = input
    .trim()
    .toLowerCase()
    .replace(/^<|>$/g, '')
    .replace(/^[a-z]+:\/\//, '')
    .split(/[/?#:]/)[0]
    .replace(/^www\./, '');
  return DOMAIN.test(host) ? host : null;
}

class LinkService {
  private domains = new Set<string>();

  public async load(): Promise<void> {
    this.domains = new Set((await prisma.linkWhitelist.findMany()).map((entry) => entry.domain));
  }

  public isAllowed(host: string): boolean {
    const clean = host.toLowerCase().replace(/^www\./, '');
    const parts = clean.split('.');
    for (let i = 0; i < parts.length - 1; i++) {
      if (this.domains.has(parts.slice(i).join('.'))) return true;
    }
    return false;
  }

  public async list(): Promise<string[]> {
    return (await prisma.linkWhitelist.findMany({ orderBy: { domain: 'asc' } })).map((entry) => entry.domain);
  }

  public async add(domain: string, added_by: string): Promise<boolean> {
    if (this.domains.has(domain)) return false;
    await prisma.linkWhitelist.upsert({ where: { domain }, create: { domain, added_by }, update: {} });
    this.domains.add(domain);
    return true;
  }

  public async remove(domain: string): Promise<boolean> {
    const result = await prisma.linkWhitelist.deleteMany({ where: { domain } });
    this.domains.delete(domain);
    return result.count > 0;
  }

  public async submit(input: {
    guild_id: string;
    url: string;
    domain: string;
    user_id: string;
    channel_id: string;
  }): Promise<{ entry: PendingLink; created: boolean }> {
    const existing = await prisma.pendingLink.findFirst({
      where: { guild_id: input.guild_id, user_id: input.user_id, domain: input.domain }
    });
    if (existing) return { entry: existing, created: false };

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const entry = await prisma.pendingLink.create({ data: { id: randomCode(8), ...input, url: input.url.slice(0, 500) } });
        return { entry, created: true };
      } catch (error) {
        if ((error as { code?: string }).code !== 'P2002' || attempt === 4) throw error;
      }
    }
    throw new Error('Could not generate a unique link ID.');
  }

  public pending(guild_id: string): Promise<PendingLink[]> {
    return prisma.pendingLink.findMany({ where: { guild_id }, orderBy: { created_at: 'asc' } });
  }

  public findPending(guild_id: string, id: string): Promise<PendingLink | null> {
    return prisma.pendingLink.findFirst({ where: { guild_id, id: id.trim().toUpperCase() } });
  }

  public async approve(entry: PendingLink, addedBy: string): Promise<number> {
    await this.add(entry.domain, addedBy);
    const result = await prisma.pendingLink.deleteMany({ where: { guildId: entry.guild_id, domain: entry.domain } });
    return result.count;
  }

  public async deny(entry: PendingLink): Promise<void> {
    await prisma.pendingLink.deleteMany({ where: { id: entry.id } });
  }

  public async approveAll(guild_id: string, added_by: string): Promise<string[]> {
    const entries = await this.pending(guild_id);
    const domains = [...new Set(entries.map((entry) => entry.domain))];
    if (domains.length === 0) return domains;

    await prisma.$transaction([
      prisma.linkWhitelist.createMany({
        data: domains.map((domain) => ({ domain, added_by })),
        skipDuplicates: true
      }),
      prisma.pendingLink.deleteMany({ where: { guild_id } })
    ]);

    for (const domain of domains) this.domains.add(domain);
    return domains;
  }

  public async denyAll(guild_id: string): Promise<number> {
    return (await prisma.pendingLink.deleteMany({ where: { guild_id } })).count;
  }
}

export const linkService = new LinkService();