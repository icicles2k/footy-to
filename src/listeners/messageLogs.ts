import { Events, Listener } from '@sapphire/framework';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, type Message, type PartialMessage } from 'discord.js';
import { Colors } from '../lib/constants.js';
import { env } from '../lib/env.js';
import { reportError } from '../lib/errors/reporter.js';
import { truncate } from '../lib/utils.js';

type AnyMessage = Message | PartialMessage;

function isCommand(message: AnyMessage): boolean {
  return (message.content ?? '').toLowerCase().startsWith(env.prefix.toLowerCase());
}

function shouldLog(message: AnyMessage): boolean {
  if (!env.messageLogChannelId || !message.inGuild()) return false;

  if (message.author?.bot || message.webhookId || message.system) return false;

  return !isCommand(message);
}

interface JumpButton {
  url: string;
  label: string;
}

function channelName(message: AnyMessage): string {
  const channel = message.guild?.channels.cache.get(message.channelId);

  return channel ? `#${channel.name}` : 'channel';
}

async function send(message: AnyMessage, embed: EmbedBuilder, jump?: JumpButton): Promise<void> {
  if (!env.messageLogChannelId) return;

  const channel = await message.client.channels.fetch(env.messageLogChannelId).catch(() => null);

  if (!channel?.isSendable()) return;

  const components = jump ? [new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(truncate(jump.label, 80)).setURL(jump.url)
  )] : [];

  await channel.send({ embeds: [embed], components, allowedMentions: { parse: [] } }).catch(() => null);
}

function author(message: AnyMessage): string {
  return message.author ? `<@${message.author.id}> (${message.author.id})` : 'Unknown';
}

const attachmentList = (message: AnyMessage) =>
  [...message.attachments.values()].map((file) => file.name ?? file.url).join(', ');

async function logEdit(before: AnyMessage, after: AnyMessage): Promise<void> {
  if (!shouldLog(after)) return;

  if (before.content === after.content || after.content === null) return;

  const embed = new EmbedBuilder()
  .setColor(Colors.Error)
  .addFields(
    { name: 'Action', value: 'Message Updated' },
    { name: 'Author', value: author(after), inline: true },
    { name: 'Channel', value: `<#${after.channelId}> (${after.channelId})`, inline: true },
    { name: 'Old Message', value: before.content ? truncate(before.content, 1000) : 'N/A' },
    { name: 'New Message', value: truncate(after.content || 'N/A', 1000) }
  )

  await send(after, embed, { url: after.url, label: 'Jump to Message' });
}

async function logDelete(message: AnyMessage): Promise<void> {
  if (!shouldLog(message)) return;

  const files = attachmentList(message);

  const embed = new EmbedBuilder()
  .setColor(Colors.Danger)
  .addFields(
    { name: 'Action', value: 'Message Deleted' },
    { name: 'Author', value: `${message.author?.username} (${message.author?.id})` },
    { name: 'Message', value: message.content ? truncate(message.content, 1000) : 'N/A' }
  )

  if (files) embed.addFields({ name: 'Attachments', value: truncate(files, 1000) });

  await send(message, embed, { url: message.url, label: `Deleted from ${channelName(message)}` });
}

async function guarded(source: string, task: () => Promise<void>): Promise<void> {
  try {
    await task();
  } catch (error) {
    await reportError(error, { source });
  }
}

export class MessageUpdateListener extends Listener<typeof Events.MessageUpdate> {
  public constructor(context: Listener.LoaderContext) {
    super(context, { name: 'messageUpdateLog', event: Events.MessageUpdate });
  }

  public override run(before: AnyMessage, after: AnyMessage) {
    return guarded('messageUpdate', () => logEdit(before, after));
  }
}

export class MessageDeleteListener extends Listener<typeof Events.MessageDelete> {
  public constructor(context: Listener.LoaderContext) {
    super(context, { name: 'messageDeleteLog', event: Events.MessageDelete });
  }

  public override run(message: AnyMessage) {
    return guarded('messageDelete', () => logDelete(message));
  }
}