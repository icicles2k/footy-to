import type { Infraction, Source } from '../../generated/prisma/client.js';
import type { APIEmbedField, Guild, GuildMember, User } from 'discord.js';
import { Colors } from '../constants.js';
import { DAY, truncate, formatDuration } from '../utils.js';

import { buildDmEmbed } from './embeds.js';
import { createInfraction, deleteInfraction, markTimeoutsEnded } from './infractions.js';
import { logInfraction, sendDm } from './modlog.js';

export interface Actor {
  id: string;
  name: string;
}

export const actorFromUser = (user: User): Actor => ({ id: user.id, name: user.username });

interface BaseOptions {
  guild: Guild;
  actor: Actor;
  reason: string;
  description?: string;
  source?: Source;
  content?: string;
}

const MUTE_RECORD_DAYS = 30;

const auditReason = (actor: Actor, reason: string) => truncate(`${reason} (by ${actor.name})`, 512);

function baseData(options: BaseOptions, user: User) {
  return {
    guildId: options.guild.id,
    source: options.source,
    userId: user.id,
    moderatorId: options.actor.id,
    reason: options.reason,
    description: options.description,
    content: options.content
  };
}

export async function Warn(
  options: BaseOptions & {
    member: GuildMember;
    expiresInDays: number;
  }
): Promise<Infraction> {
  const { guild, member, reason, expiresInDays } = options;

  const infraction = await createInfraction({
    ...baseData(options, member.user),
    type: 'WARN',
    expiresAt: new Date(Date.now() + expiresInDays * DAY)
  });

  const fields: APIEmbedField[] = [];

  fields.push({ name: 'Expires', value: formatDuration(expiresInDays * DAY) });

  await sendDm(
    member.user,
    buildDmEmbed({ guild, title: `You've been warned in ${guild.name}.`, color: Colors.Warning, description: 'You received a warning, further infractions may result in an escalated punishment.', reason, infractionId: infraction.id, fields })
  );

  await logInfraction(guild, infraction);

  return infraction;
}

export async function Verbal(
  options: BaseOptions & {
    member: GuildMember;
    expiresInDays: number;
  }
): Promise<Infraction> {
  const { guild, member, expiresInDays } = options;

  const infraction = await createInfraction({
    ...baseData(options, member.user),
    type: 'VERBAL',
    expiresAt: new Date(Date.now() + expiresInDays * DAY)
  });

  const fields: APIEmbedField[] = [];

  fields.push({ name: 'Expires', value: formatDuration(expiresInDays * DAY) });

  await logInfraction(guild, infraction);

  return infraction;
}

export async function Filestrike(
  options: BaseOptions & {
    member: GuildMember;
  }
): Promise<Infraction> {
  const { guild, member, reason } = options;

  const infraction = await createInfraction({
    ...baseData(options, member.user),
    type: 'FILESTRIKE',
  });

  const fields: APIEmbedField[] = [];

  await sendDm(
    member.user,
    buildDmEmbed({ guild, title: `You've received a strike in ${guild.name}.`, color: Colors.Danger, reason, infractionId: infraction.id, fields })
  );

  await logInfraction(guild, infraction);

  return infraction;
}

export async function Note(options: BaseOptions & { member: GuildMember }): Promise<Infraction> {
  const { member } = options;

  const infraction = await createInfraction({ ...baseData(options, member.user), type: 'NOTE' });

  return infraction;
}

export async function Mute(
  options: BaseOptions & { member: GuildMember; durationMs: number; dmFields?: APIEmbedField[] }
): Promise<Infraction> {
  const { guild, member, reason, durationMs } = options;

  const infraction = await createInfraction({
    ...baseData(options, member.user),
    type: 'MUTE',
    durationMs,
    endsAt: new Date(Date.now() + durationMs),
    expiresAt: new Date(Date.now() + MUTE_RECORD_DAYS * DAY)
  });

  try {
    await member.timeout(durationMs, auditReason(options.actor, reason));
  } catch (error) {
    await deleteInfraction(infraction.id);

    throw error;
  }

  await sendDm(
    member.user,
    buildDmEmbed({
      guild,
      title: `You've been muted in ${guild.name}.`,
      color: Colors.Warning,
      reason,
      infractionId: infraction.id,
      fields: [...(options.dmFields ?? []), { name: 'Expires', value: formatDuration(durationMs) }]
    })
  );

  await logInfraction(guild, infraction);

  return infraction;
}

export async function Unmute(options: BaseOptions & { member: GuildMember }): Promise<Infraction> {
  const { guild, member, reason } = options;

  await member.timeout(null, auditReason(options.actor, reason));

  await markTimeoutsEnded(guild.id, member.id);

  const infraction = await createInfraction({ ...baseData(options, member.user), type: 'UNMUTE' });

  await sendDm(
    member.user,
    buildDmEmbed({ guild, title: `You've been unmuted in ${guild.name}.`, color: Colors.Success, reason, infractionId: infraction.id })
  );

  await logInfraction(guild, infraction);

  return infraction;
}

export async function Ban(
  options: BaseOptions & { user: User; inGuild: boolean; deleteMessageSeconds?: number }
): Promise<Infraction> {
  const { guild, user, reason } = options;

  const infraction = await createInfraction({ ...baseData(options, user), type: 'BAN' });

  if (options.inGuild) {
    await sendDm(
      user,
      buildDmEmbed({
        guild,
        title: `You've been banned from ${guild.name}.`,
        color: Colors.Danger,
        reason,
        infractionId: infraction.id,
      })
    );
  }

  try {
    await guild.members.ban(user.id, {
      reason: auditReason(options.actor, reason),
      deleteMessageSeconds: options.deleteMessageSeconds ?? 0
    });
  } catch (error) {
    await deleteInfraction(infraction.id);

    throw error;
  }

  await logInfraction(guild, infraction);

  return infraction;
}

export async function Unban(options: BaseOptions & { user: User }): Promise<Infraction> {
  const { guild, user, reason } = options;

  await guild.members.unban(user.id, auditReason(options.actor, reason));

  const infraction = await createInfraction({ ...baseData(options, user), type: 'UNBAN' });

  await logInfraction(guild, infraction);

  return infraction;
}

export async function Kick(options: BaseOptions & { member: GuildMember }): Promise<Infraction> {
  const { guild, member, reason } = options;

  const infraction = await createInfraction({ ...baseData(options, member.user), type: 'KICK' });

  await sendDm(
    member.user,
    buildDmEmbed({
      guild,
      title: `You've been kicked from ${guild.name}.`,
      color: Colors.Orange,
      reason,
      infractionId: infraction.id,
      description: 'You may rejoin the server, but further infractions may result in escalated punishments.'
    })
  );

  try {
    await member.kick(auditReason(options.actor, reason));
  } catch (error) {
    await deleteInfraction(infraction.id);

    throw error;
  }

  await logInfraction(guild, infraction);

  return infraction;
}