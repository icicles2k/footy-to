import type { Args, Command } from '@sapphire/framework';
import { EmbedBuilder, type APIEmbedField, type Message } from 'discord.js';
import { userError } from '../../lib/errors/userError.js';
import { TYPE_COLOR, TYPE_LABEL } from '../../lib/moderation/embeds.js';
import { findInfraction } from '../../lib/moderation/infractions.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { truncate, formatDuration } from '../../lib/utils.js';

export class InfractionInfoCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'case',
      aliases: ['infractioninfo', 'punishinfo', 'caseinfo'],
      category: 'moderation',
      description: "Shows the details of an infraction.",
      staffOnly: true,
      usage: 'case [id]',
      examples: ['case 9329476685632145331']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    if (args.finished) throw userError('You must provide an infraction ID.');

    const id = await args.pick('string');

    const infraction = await findInfraction(message.guild.id, id);

    if (!infraction) throw userError('There was no infraction found with this ID.');

    const unix = (date: Date) => Math.floor(date.getTime() / 1000);

    const fields: APIEmbedField[] = [
      { name: 'Action', value: `${TYPE_LABEL[infraction.type]} ${infraction.source === 'AUTOMOD' ? ' [Automod]' : ''}` },
      { name: 'Moderator', value: `<@${infraction.moderator_id}> (${infraction.moderator_id})`, inline: true },
      { name: 'Target', value: `<@${infraction.user_id}> (${infraction.user_id})`, inline: true },
      { name: 'Reason', value: truncate(infraction.reason, 1024) },
    ];

    if (infraction.content) {
      fields.push({ name: 'Message', value: truncate(infraction.content, 1024) });
    }

    if (infraction.duration !== null) {
      fields.push({ name: 'Duration', value: formatDuration(Number(infraction.duration)) });
    }

    if (infraction.expires_at) {
        fields.push({ name: 'Expires', value: infraction.expires_at ? `<t:${unix(infraction.expires_at)}:F>` : 'Never' });
    }

    if (infraction.id) {
        fields.push({ name: 'ID', value: `**\`${infraction.id}\`**`, inline: true });
    }

    if (infraction.timestamp) {
        fields.push({ name: 'Date', value: `<t:${unix(infraction.timestamp)}:F>`, inline: true })
    }

    const embed = new EmbedBuilder()
      .setColor(TYPE_COLOR[infraction.type])
      .addFields(fields)

    await message.channel.send({ embeds: [embed] });
  }
}