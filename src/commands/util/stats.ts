import { version as sapphireVersion, type Command } from '@sapphire/framework';
import { version as discordJsVersion, type Message } from 'discord.js';
import { prisma } from '../../lib/database/prisma.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { plural } from '../../lib/utils.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function readVersion(): string {
  try {
    const file = join(import.meta.dirname, '..', '..', 'package.json');

    return (JSON.parse(readFileSync(file, 'utf8')) as { version?: string }).version ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

const version = readVersion();

function formatUptime(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return [plural(days, 'day'), plural(hours, 'hour'), plural(minutes, 'minute'), plural(seconds, 'second')].join(' ');
}

export class StatsCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'stats',
      category: 'util',
      description: "Shows the bot's statistics.",
      staffOnly: true
    });
  }

  public override async messageRun(message: Message<true>) {
    const total = await prisma.infraction.count({
      where: { guild_id: message.guild.id, type: { in: ['WARN', 'MUTE', 'KICK', 'FILESTRIKE', 'BAN'] } }
    });

    const stats = {
      uptime: formatUptime(process.uptime()),
      ping: `${message.client.ws.ping}ms`,
      totalGuilds: message.client.guilds.cache.size.toLocaleString('en-US'),
      totalPunishments: total.toLocaleString('en-US'),
      botVersion: `v${version}`,
      nodeVersion: process.version,
      discordJsVersion: `v${discordJsVersion}`,
      sapphireJsVersion: `v${sapphireVersion}`,
      timestamp: new Date().toISOString()
    };

    await message.channel.send({
      content: ['```json', JSON.stringify(stats, null, 2), '```'].join('\n'),
      allowedMentions: { parse: [] }
    });
  }
}