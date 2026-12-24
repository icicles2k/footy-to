import type { Args, Command } from '@sapphire/framework';
import { EmbedBuilder, type Message } from 'discord.js';
import { findAlts } from '../../lib/moderation/alts.js';
import { getExecutor, pickMember } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { truncate } from '../../lib/utils.js';

export class WhoisCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'whois',
      aliases: ['ui'],
      category: 'util',
      description: 'Returns detailed information on a user.',
      usage: 'whois <user>',
      examples: ['whois 1537241823267791008']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const target = args.finished ? await getExecutor(message) : await pickMember(args, message.guild, 'look up');
    const unix = (ms: number) => Math.floor(ms / 1000);

    const roles =
      target.roles.cache
        .filter((role) => role.id !== message.guild.id)
        .sort((a, b) => b.position - a.position)
        .map((role) => role.toString())
        .join(', ') || 'No roles found.';

    const embed = new EmbedBuilder()
      .setColor(target.roles.highest.color || 0)
      .setAuthor({ name: `${target.user.username}`, iconURL: target.user.displayAvatarURL() })
      .setDescription(`<@${target.id}>`)
      .setThumbnail(target.user.displayAvatarURL())
      .addFields(
        { name: 'Username', value: target.user.username, inline: true },
        { name: 'ID', value: target.id, inline: true },
        { name: '​', value: '​', inline: true },
        { name: 'Creation Date', value: `<t:${unix(target.user.createdTimestamp)}:F>`, inline: true },
        {
          name: 'Server Join Date',
          value: target.joinedTimestamp ? `<t:${unix(target.joinedTimestamp)}:F>` : 'Unknown',
          inline: true
        },
        { name: '​', value: '​', inline: true },
        { name: 'Roles', value: truncate(roles, 1024) }
      );

    const alts = await findAlts(message.guild.id, target.id);

    if (alts.length > 0) {
      embed.addFields({ name: 'Alts', value: truncate(alts.map((id) => `<@${id}>`).join(', '), 1024) });
    }

    await message.channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
  }
}