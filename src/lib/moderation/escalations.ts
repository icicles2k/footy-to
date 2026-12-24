import type { GuildMember } from 'discord.js';
import type { Action, Escalation } from '../../generated/prisma/client.js';
import { prisma } from '../database/prisma.js';
import { formatDuration } from '../utils.js';
import { Ban, Kick, Mute, type Actor } from './actions.js';
import { countActiveWarns } from './infractions.js';

export const MAX_STEP_WARNS = 20;

export function listSteps(guild_id: string): Promise<Escalation[]> {
  return prisma.escalation.findMany({ where: { guild_id }, orderBy: { warns: 'asc' } });
}

export function setStep(guild_id: string, warns: number, action: Action, durationMs: number | null): Promise<Escalation> {
  const data = { action, durationMs: action === 'MUTE' && durationMs !== null ? BigInt(durationMs) : null };

  return prisma.escalation.upsert({
    where: { guild_id_warns: { guild_id, warns } },
    create: { guild_id, warns, ...data },
    update: data
  });
}

export async function removeStep(guild_id: string, warns: number): Promise<boolean> {
  return (await prisma.escalation.deleteMany({ where: { guild_id, warns } })).count > 0;
}

export function describeStep(step: Pick<Escalation, 'action' | 'duration'>): string {
  if (step.action === 'MUTE') return `mute for ${formatDuration(Number(step.duration ?? 0))}`;

  return step.action === 'KICK' ? 'kick' : 'ban';
}

export async function applyEscalation(member: GuildMember, actor: Actor): Promise<string | null> {
  const guild_id = member.guild.id;

  const warns = await countActiveWarns(guild_id, member.id);

  const step = await prisma.escalation.findUnique({ where: { guild_id_warns: { guild_id, warns } } });

  if (!step) return null;

  const reason = `Accumulating ${warns} warnings within 30 days.`
  const base = { guild: member.guild, actor, reason, source: 'MANUAL' as const };
  const who = `<@${member.id}>`;
  const lead = `${who} accumulated ${warns} warnings within 30 days`;

  if (step.action === 'MUTE') {
    const durationMs = Number(step.duration ?? 0);

    await Mute({ ...base, member, durationMs });

    return `${lead} and was muted for ${formatDuration(durationMs)}.`;
  }

  if (step.action === 'KICK') {
    await Kick({ ...base, member });

    return `${lead} and was kicked.`;
  }

  await Ban({ ...base, user: member.user, inGuild: true });

  return `${lead} and was banned.`;
}