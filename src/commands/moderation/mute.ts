import type { Args, Command } from '@sapphire/framework';
import { type Message } from 'discord.js';
import { max_timeout_ms } from '../../lib/constants.js';
import { userError } from '../../lib/errors/userError.js';
import { actorFromUser, Mute } from '../../lib/moderation/actions.js';
import { assertCanModerate, getExecutor, pickMember, pickReason } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { parseDuration, withLock, announce, formatDuration } from '../../lib/utils.js';
import { findAlts } from '../../lib/moderation/alts.js';

export class MuteCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'mute',
      description: 'Mutes a target.',
      category: 'moderation',
      staffOnly: true,
      aliases: ['m', 'shut', 'stfu', 'timeout'],
      usage: 'mute [user] [duration] [reason]',
      examples: ['mute 792168652563808306 6h 3 strikes']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const executor = await getExecutor(message);

    const member = await pickMember(args, message.guild, 'mute');

    assertCanModerate(executor, member, 'mute', 'moderatable');

    const durationArg = await args.pickResult('string');

    if (durationArg.isErr()) throw userError('You must provide a duration.');

    const durationMs = parseDuration(durationArg.unwrap());

    if (durationMs === null || durationMs < 1000) {
      throw userError('You must provide a valid duration (eg. `10s`, `30m`, `6h`, `2d`).');
    }

    if (durationMs > max_timeout_ms) throw userError('You cannot set a duration longer than 28 days');

    const reason = await pickReason(args);

    if (member.isCommunicationDisabled()) throw userError('This target is already muted.');

    await withLock(`mute:${member.id}`, 'mute', async () => {
      const infraction = await Mute({
        guild: message.guild,
        member,
        actor: actorFromUser(message.author),
        reason,
        durationMs
      });

      const alts = await findAlts(message.guild.id, member.id).catch(() => []);
      const altNote = alts.length ? `\n-# This target has the following alts registered: ${alts.slice(0, 3).map((id) => `<@${id}>`).join(', ')}${alts.length > 3 ? ` and +${alts.length - 3}` : ''}` : '';

      await announce(message, `Muted <@${member.id}>. (${formatDuration(durationMs)}) (**\`${infraction.id}\`**)${altNote}`);
    });
  }
}