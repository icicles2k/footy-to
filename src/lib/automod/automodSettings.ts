import { prisma } from '../database/prisma.js';

export const AUTOMOD_MODULES = {
  duplicate: 'Duplicate messages',
  links: 'Links (whitelist and approval queue)',
  emoji: 'Excessive emojis',
  walltext: 'Walls of text',
  words: 'Severe and filtered words',
  spam: 'Message bursts (many messages in a few seconds)',
  mentions: 'Mention spam',
  caps: 'Excessive capital letters',
  invisible: 'Zalgo and invisible characters',
  scam: 'Scam messages and look-alike domains'
} as const;

export type AutomodModule = keyof typeof AUTOMOD_MODULES;

export function isModule(value: string): value is AutomodModule {
  return value in AUTOMOD_MODULES;
}

class AutomodSettings {
  private readonly disabled = new Set<string>();
  private readonly key = (guild_id: string, module: string) => `${guild_id}:${module}`;

  public async load(): Promise<void> {
    this.disabled.clear();
    for (const row of await prisma.automodModule.findMany({ where: { enabled: false } })) {
      this.disabled.add(this.key(row.guild_id, row.module));
    }
  }

  public isEnabled(guild_id: string, module: AutomodModule): boolean {
    return !this.disabled.has(this.key(guild_id, module));
  }

  public async set(guild_id: string, module: AutomodModule, enabled: boolean): Promise<void> {
    await prisma.automodModule.upsert({
      where: { guild_id_module: { guild_id, module } },
      create: { guild_id, module, enabled },
      update: { enabled }
    });
    if (enabled) this.disabled.delete(this.key(guild_id, module));
    else this.disabled.add(this.key(guild_id, module));
  }
}

export const automodSettings = new AutomodSettings();