import type { Args, Command } from '@sapphire/framework';
import type { Message } from 'discord.js';
import { Colors, max_timeout_ms, max_reason_length } from '../../lib/constants.js';
import { userError } from '../../lib/errors/userError.js';
import { buildDmEmbed } from '../../lib/moderation/embeds.js';
import { findInfraction, updateTimeoutLength } from '../../lib/moderation/infractions.js';
import { sendDm } from '../../lib/moderation/modlog.js';
import { assertCanModerate, getExecutor } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { noop, truncate, formatDuration, parseDuration, withLock } from '../../lib/utils.js';

export class DurationCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'duration',
      aliases: ['muteduration', 'mutetime'],
      description: 'Changes the duration of a target\'s mute infraction.',
      category: 'moderation',
      staffOnly: true,
      usage: 'duration [id] [duration] <reason>',
      examples: ['duration 1537241823267791008 6h']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const executor = await getExecutor(message);

    const { guild } = message;

    const idArg = await args.pickResult('string');

    if (idArg.isErr()) throw userError('You must provide the infraction ID of the mute.');

    const infraction = await findInfraction(guild.id, idArg.unwrap());

    if (!infraction) throw userError('I could not find an infraction with that ID.');

    if (infraction.type !== 'MUTE') throw userError('That infraction is not a mute.');

    const member = await guild.members.fetch(infraction.user_id).catch(() => null);
    if (!member) throw userError('Invalid ID. The target may not be in the server.');
    assertCanModerate(executor, member, 'change the mute of', 'moderatable');

    const durationArg = await args.pickResult('string');
    if (durationArg.isErr()) throw userError('You must provide a new duration.');

    const raw = durationArg.unwrap().trim();

    const mode = raw.startsWith('+') ? 'add' : raw.startsWith('-') ? 'subtract' : 'set';

    const amountMs = parseDuration(mode === 'set' ? raw : raw.slice(1));

    if (amountMs === null || amountMs < 1000) {
      throw userError('You must provide a valid duration.');
    }

    const reason = (await args.restResult('string')).unwrapOr('').trim();

    if (reason.length > max_reason_length) {
      throw userError('Your reason is too long.');
    }

    if (!member.isCommunicationDisabled()) throw userError('This target is not muted.');

    const previousEnd = member.communicationDisabledUntil;
    const remainingMs = Math.max(0, previousEnd.getTime() - Date.now());
    const newMs = mode === 'set' ? amountMs : mode === 'add' ? remainingMs + amountMs : remainingMs - amountMs;

    if (newMs < 1000) throw userError('You must set a duration greater than a second.');
    if (newMs > max_timeout_ms) throw userError('You cannot set a duration longer than 28 days.');

    await withLock(`duration:${member.id}`, 'duration change', async () => {
      const newEnd = new Date(Date.now() + newMs);

      await member.timeout(newMs, truncate(`Mute duration changed by ${message.author.username}${reason ? `: ${reason}` : ''}`, 512));

      const totalMs = Date.now() - infraction.timestamp.getTime() + newMs;

      await updateTimeoutLength(infraction.id, totalMs, newEnd);

      await message.delete().catch(noop);

      await message.channel.send(`Updated duration for <@${member.id}>. (${formatDuration(newMs)})`);

      await sendDm(
        member.user,
        buildDmEmbed({
          guild,
          title: `Your duration was changed in ${guild.name}.`,
          color: Colors.Success,
          reason: reason || 'No reason provided.',
          infractionId: infraction.id,
          fields: [{ name: 'Expires', value: formatDuration(newMs) }]
        })
      );
    });
  }
}