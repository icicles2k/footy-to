import { Events, Listener } from '@sapphire/framework';
import type { Message } from 'discord.js';
import { clearAfk, getAfk } from '../lib/afk.js';
import { automod } from '../lib/automod/automod.js';
import { noop } from '../lib/utils.js';

const AFK_GRACE_MS = 3000;

export class MessageCreateListener extends Listener<typeof Events.MessageCreate> {
  public constructor(context: Listener.LoaderContext) {
    super(context, { event: Events.MessageCreate });
  }

  public override async run(message: Message) {
    void automod.handle(message);
    if (message.author.bot || !message.inGuild()) return;

    const guildId = message.guild.id;

    const own = getAfk(guildId, message.author.id);

    if (own && Date.now() - own.created_at.getTime() > AFK_GRACE_MS) {
      await clearAfk(guildId, message.author.id);

      const reply = await message
        .reply({ content: 'Welcome back! I removed your AFK.', allowedMentions: { parse: [], repliedUser: false } })
        .catch(() => null);

      if (reply) setTimeout(() => reply.delete().catch(noop), 8000);
    }

    for (const user of message.mentions.users.values()) {
      if (user.id === message.author.id || user.bot) continue;

      const status = getAfk(guildId, user.id);

      if (!status) continue;

      await message.reply({ content: `<@${user.id}> is currently AFK, reason: **${status.reason}**`, allowedMentions: { parse: [], repliedUser: false } }).catch(noop);
    }
  }
}