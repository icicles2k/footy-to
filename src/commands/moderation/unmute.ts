import type { Args, Command } from '@sapphire/framework';
import { type Message } from 'discord.js';
import { userError } from '../../lib/errors/userError.js';
import { actorFromUser, Unmute } from '../../lib/moderation/actions.js';
import { pickMember, pickReason } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { withLock, announce } from '../../lib/utils.js';
import { findAlts } from '../../lib/moderation/alts.js';

export class UnmuteCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'unmute',
      description: 'Unmutes a target.',
      category: 'moderation',
      staffOnly: true,
      aliases: ['unshut', 'unstfu', 'untimeout'],
      usage: 'unmute [user] [reason]',
      examples: ['unmute 792168652563808306 enough time passed']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const member = await pickMember(args, message.guild, 'unmute');
    const reason = await pickReason(args);

    if (!member.isCommunicationDisabled()) throw userError('This target is not muted.');

    await withLock(`unmute:${member.id}`, 'unmute', async () => {
      const infraction = await Unmute({
        guild: message.guild,
        member,
        actor: actorFromUser(message.author),
        reason
      });

      const alts = await findAlts(message.guild.id, member.id).catch(() => []);
      const altNote = alts.length ? `\n-# This target has the following alts registered: ${alts.slice(0, 3).map((id) => `<@${id}>`).join(', ')}${alts.length > 3 ? ` and +${alts.length - 3}` : ''}` : '';

      await announce(message, `Unmuted <@${member.id}>. (**\`${infraction.id}\`**)${altNote}`);
    });
  }
}