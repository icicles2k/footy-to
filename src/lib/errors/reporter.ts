import { container } from '@sapphire/framework';
import { randomUUID } from 'node:crypto';
import { EmbedBuilder, type Message } from 'discord.js';
import { prisma } from '../database/prisma.js';
import { env } from '../env.js';
import { Colors } from '../constants.js';
import { truncate } from '../utils.js';
import { logger } from '../logging/logger.js';

function toErrorMessage(value: unknown): string {
    if (typeof value === 'string') return value;

    try {
        return JSON.stringify(value) ?? String(value);
    } catch {
        return String(value);
    }
}

interface ErrorContext {
    command?: string;
    source?: string;
    message?: Message;
    guildId?: string;
    userId?: string;
    channelId?: string;
}

export async function reportError(error: unknown, context: ErrorContext = {}): Promise<string> {
    const id = randomUUID();
    const err = error instanceof Error ? error : new Error(toErrorMessage(error));

    const where = context.command ? `command "${context.command}"` : context.source ? `"${context.source}"` : 'unknown source';
    const guild_id = context.guildId ?? context.message?.guildId ?? undefined;
    const user_id = context.userId ?? context.message?.author.id;
    const channel_id = context.channelId ?? context.message?.channelId;

    logger.error(`[${id}] Error in ${where} (guild=${guild_id ?? '-'} user=${user_id ?? '-'})`, err);

    try {
        await prisma.errorReport.create({
            data: {
                id,
                command: context.command ?? (context.source ? `source:${context.source}` : null),
                user_id,
                guild_id,
                channel_id,
                name: err.name,
                message: truncate(err.message, 2000),
                stack: err.stack ? truncate(err.stack, 8000) : null
            }
        });
    } catch (dbError) {
        logger.warn(`[${id}] Failed to store this report in the database:`, dbError);
    }

    if (env.errorLogChannelId) {
        try {
            const channel = await container.client.channels.fetch(env.errorLogChannelId);

            if (channel?.isSendable()) {
                const embed = new EmbedBuilder()
                .setColor(Colors.Error)
                .addFields(
                    { name: 'User', value: user_id ? `<@${user_id}> (${user_id})` : 'n/a', inline: true },
                    { name: 'Channel', value: channel_id ? `<#${channel_id}>` : 'n/a', inline: true },
                    { name: 'Error', value: `\`\`\`${truncate(`${err.name}: ${err.message}`, 900)}\`\`\`` },
                    { name: 'ID', value: `**\`${id}\`**` }
                )

                await channel.send({ embeds: [embed] });
            }
        } catch (channelError) {
            logger.warn(`[${id}] Failed to post this error in the log channel:`, channelError);
        }
    }

    return id;
}