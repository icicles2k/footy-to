import type { Infraction } from '../../generated/prisma/client.js';
import type { EmbedBuilder, Guild, User } from 'discord.js';
import { env } from '../env.js';
import { logger } from '../logging/logger.js';
import { buildLogEmbed } from './embeds.js';

export async function sendToModLog(guild: Guild, embed: EmbedBuilder): Promise<void> {
  try {
    const channel = await guild.channels.fetch(env.modLogChannelId);
    
    if (channel?.isSendable()) {
      await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
    } else {
      logger.warn(`The mod-log channel ${env.modLogChannelId} was not found in guild ${guild.id} or is not a text channel.`);
      logger.warn('Failed to find the mod-log channel provided in the .env file.');
    }
  } catch (error) {
    logger.warn(`Failed to post to the mod-log channel in guild ${guild.id}:`, error);
  }
}

export function logInfraction(guild: Guild, infraction: Infraction): Promise<void> {
  return sendToModLog(guild, buildLogEmbed(infraction));
}

export async function sendDm(user: User, embed: EmbedBuilder): Promise<boolean> {
  try {
    await user.send({ embeds: [embed] });

    return true;
  } catch (error) {
    logger.debug(`Could not DM ${user.username} (${user.id}):`, error);
    
    return false;
  }
}