import type { Infraction, Punishment } from '../../generated/prisma/client.js';
import { EmbedBuilder, type APIEmbedField, type Guild } from 'discord.js';
import { Colors } from '../constants.js';
import { truncate, formatDuration } from '../utils.js';

export const TYPE_LABEL: Record<Punishment, string> = {
    UNBAN: 'Unban',
    UNMUTE: 'Unmute',
    NOTE: 'Note',
    VERBAL: 'Verbal',
    WARN: 'Warn',
    MUTE: 'Mute',
    KICK: 'Kick',
    FILESTRIKE: 'Filestrike',
    BAN: 'Ban'
};

export const TYPE_COLOR: Record<Punishment, number> = {
    UNBAN: Colors.Success,
    UNMUTE: Colors.Success,
    NOTE: Colors.Success,
    VERBAL: Colors.Warning,
    WARN: Colors.Warning,
    MUTE: Colors.Warning,
    KICK: Colors.Orange,
    FILESTRIKE: Colors.Orange,
    BAN: Colors.Danger
};

const unixSeconds = (date: Date) => Math.floor(date.getTime() / 1000);

export function buildLogEmbed(infraction: Infraction): EmbedBuilder {
    const fields: APIEmbedField[] = [
        { name: 'Action', value: `${TYPE_LABEL[infraction.type]}${infraction.source === 'AUTOMOD' ? ' [Automod]' : ''}` },
        { name: 'Moderator', value: `<@${infraction.moderator_id}> (${infraction.moderator_id})`, inline: true },
        { name: 'Target', value: `<@${infraction.user_id}> (${infraction.user_id})`, inline: true },
        { name: 'Reason', value: truncate(infraction.reason, 1000) },
    ];

    if (infraction.content) {
        fields.push({ name: 'Message', value: truncate(infraction.content, 1000) });
    }

    if (infraction.duration !== null) {
        fields.push({ name: 'Duration', value: formatDuration(Number(infraction.duration)) });
    }

    if (infraction.expires_at) {
        fields.push({ name: 'Expires', value: `<t:${unixSeconds(infraction.expires_at)}:R>` });
    }

    if (infraction.id) {
        fields.push({ name: 'ID', value: `**\`${infraction.id}\`**`, inline: true });
    }

    if (infraction.timestamp) {
        fields.push({ name: 'Date', value: `<t:${unixSeconds(infraction.timestamp)}:R>`, inline: true });
    }

    return new EmbedBuilder()
    .setColor(TYPE_COLOR[infraction.type])
    .addFields(fields)
}

interface DmOptions {
    guild: Guild;
    title: string;
    color: number;
    reason: string;
    infractionId?: string;
    description?: string;
    fields?: APIEmbedField[];
}

export function buildDmEmbed(options: DmOptions): EmbedBuilder {
  const client = options.guild.client;

  const embed = new EmbedBuilder()
    .setColor(options.color)
    .setAuthor({ name: client.user.username, iconURL: client.user.displayAvatarURL() })
    .setTitle(options.title)
    .addFields(
        { name: 'Reason', value: truncate(options.reason, 1000) }, ...(options.fields ?? []),
        { name: 'ID', value: `**\`${options.infractionId}\`**` }
    )

  if (options.description) embed.setDescription(options.description);

  return embed;
}