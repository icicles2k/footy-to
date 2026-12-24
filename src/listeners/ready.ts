import { Events, Listener } from '@sapphire/framework';
import type { Client } from 'discord.js';
import { Colors, presence_activities, presence_interval_ms } from '../lib/constants.js';
import { env } from '../lib/env.js';
import { prisma } from '../lib/database/prisma.js';
import { loadAfk } from '../lib/afk.js'; 
import { reportError } from '../lib/errors/reporter.js';
import { automodSettings } from '../lib/automod/automodSettings.js';
import { linkService } from '../lib/automod/links.js';
import { automod } from '../lib/automod/automod.js';
import { wordFilter } from '../lib/automod/wordFilter.js';
import { buildDmEmbed } from '../lib/moderation/embeds.js';
import { purgeOldInfractions } from '../lib/moderation/infractions.js';
import { sendDm } from '../lib/moderation/modlog.js';
import { logger } from '../lib/logging/logger.js';
import { DAY, HOUR, MINUTE } from '../lib/utils.js';
import { cooldowns } from '../lib/database/cooldowns.js';

function safely(name: string, task: () => Promise<void>): () => Promise<void> {
  return async () => {
    try {
      await task();
    } catch (error) {
      await reportError(error, { source: `task:${name}` });
    }
  };
}

async function notifyEndedTimeouts(client: Client<true>): Promise<void> {
  const due = await prisma.infraction.findMany({
    where: { type: 'MUTE', end_notified: false, ends_at: { lte: new Date() } },
    orderBy: { ends_at: 'asc' },
    take: 50
  });

  for (const infraction of due) {
    const guild = client.guilds.cache.get(infraction.guild_id);
    const member = guild ? await guild.members.fetch(infraction.user_id).catch(() => null) : null;

    // A newer mute may have extended the timeout: wait until it really ended.
    if (member?.isCommunicationDisabled()) continue;

    const claimed = await prisma.infraction.updateMany({
      where: { id: infraction.id, end_notified: false },
      data: { end_notified: true }
    });
    if (claimed.count === 0 || !guild || !member) continue;

    await sendDm(
      member.user,
      buildDmEmbed({
        guild,
        title: `You've been unmuted in ${guild.name}.`,
        color: Colors.Success,
        reason: '[Auto] Mute Cleared',
        infractionId: infraction.id
      })
    );
  }
}

async function housekeeping(): Promise<void> {
  const purged = await purgeOldInfractions(env.retentionDays);
  if (purged > 0) logger.info(`Deleted ${purged} infraction(s) that expired more than ${env.retentionDays} days ago.`);

  await prisma.errorReport.deleteMany({ where: { created_at: { lt: new Date(Date.now() - 30 * DAY) } } });

  cooldowns.purgeExpired();
  automod.prune();
}

function startTasks(client: Client<true>): void {
  const notify = safely('notify-ended-timeouts', () => notifyEndedTimeouts(client));
  const clean = safely('housekeeping', housekeeping);

  setInterval(notify, MINUTE);
  setInterval(clean, HOUR);

  void notify();
  void clean();
}

export class ReadyListener extends Listener<typeof Events.ClientReady> {
  public constructor(context: Listener.LoaderContext) {
    super(context, { event: Events.ClientReady, once: true });
  }

  public override async run(client: Client<true>) {
    const commandCount = this.container.stores.get('commands').size;
    this.container.logger.info(`Application logged in successfully as ${client.user.tag} (${client.user.id}) and loaded ${commandCount} command${commandCount === 1 ? '' : 's'}.`);

    let index = 0;

    const rotate = () => {
      client.user.setActivity(presence_activities[index]);
      index = (index + 1) % presence_activities.length;
    };

    try {
      await wordFilter.load();
    } catch (error) {
      await reportError(error, { source: 'automod word filter load' });
    }

    try {
      await loadAfk();
      await linkService.load();
      await automodSettings.load();
    } catch (error) {
      await reportError(error, { source: 'afk, link and automod settings load' });
    }

    startTasks(client);
    
    rotate();
    setInterval(rotate, presence_interval_ms);
  }
}