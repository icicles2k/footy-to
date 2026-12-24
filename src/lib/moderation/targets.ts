import type { Args } from '@sapphire/framework';
import type { Guild, GuildMember, Message, User } from 'discord.js';
import { max_reason_length } from '../constants.js';
import { userError } from '../errors/userError.js';

export async function getExecutor(message: Message<true>): Promise<GuildMember> {
  return message.member ?? message.guild.members.fetch(message.author.id);
}

export async function pickUser(args: Args, verb: string): Promise<User> {
  if (args.finished) throw userError(`You must provide a target to ${verb}.`);

  const result = await args.pickResult('user');

  if (result.isErr()) throw userError('You must provide a valid target.');

  return result.unwrap();
}

export async function pickMember(args: Args, guild: Guild, verb: string): Promise<GuildMember> {
  const user = await pickUser(args, verb);
  const member = await guild.members.fetch(user.id).catch(() => null);

  if (!member) throw userError('Invalid ID. Target may not be in the server.');

  return member;
}

export async function pickReason(args: Args): Promise<string> {
  const result = await args.restResult('string');

  if (result.isErr()) throw userError('You must provide a reason.');

  const reason = result.unwrap().trim();

  if (!reason) throw userError('You must provide a reason.');

  if (reason.length > max_reason_length) {
    throw userError('Your reason is too long.');
  }

  return reason;
}

type Capability = 'moderatable' | 'manageable' | 'bannable' | 'kickable' | null;

export function assertCanModerate(
  executor: GuildMember,
  target: GuildMember,
  verb: string,
  capability: Capability,
  options: { allowBots?: boolean } = {}
): void {
  if (target.user.bot && !options.allowBots) throw userError(`You cannot ${verb} a bot.`);

  if (target.id === executor.id) throw userError(`You cannot ${verb} yourself.`);

  if (target.id === target.guild.ownerId) throw userError(`You cannot ${verb} the server owner.`);

  if (executor.id !== executor.guild.ownerId) {
    const executorTop = executor.roles.highest.position;

    const targetTop = target.roles.highest.position;

    if (targetTop > executorTop) throw userError(`You cannot ${verb} this target because they're a staff member.`);

    if (targetTop === executorTop) throw userError(`You cannot ${verb} this target because they're a staff member.`);
  }

  if (capability && !target[capability]) {
    throw userError(`I cannot ${verb} this target.`);
  }
}