import type { Args, Command } from '@sapphire/framework';
import { type Message } from 'discord.js';
import { actorFromUser, Verbal } from '../../lib/moderation/actions.js';
import { assertCanModerate, getExecutor, pickMember, pickReason } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { withLock, announce } from '../../lib/utils.js';
import { findAlts } from '../../lib/moderation/alts.js';

export class VerbalCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'verbal',
      description: 'Verbals a target.',
      category: 'moderation',
      staffOnly: true,
      aliases: ['v'],
      usage: 'verbal [user] [reason]',
      examples: ['verbal 792168652563808306 spamming']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const executor = await getExecutor(message);

    const member = await pickMember(args, message.guild, 'verbal');

    assertCanModerate(executor, member, 'verbal', null);

    const reason = await pickReason(args);

    await withLock(`verbal:${member.id}`, 'verbal', async () => {
      const infraction = await Verbal({
        guild: message.guild,
        member,
        actor: actorFromUser(message.author),
        reason,
        expiresInDays: 1
      });

      const alts = await findAlts(message.guild.id, member.id).catch(() => []);
      const altNote = alts.length ? `\n-# This target has the following alts registered: ${alts.slice(0, 3).map((id) => `<@${id}>`).join(', ')}${alts.length > 3 ? ` and +${alts.length - 3}` : ''}` : '';

      await announce(message, `Logged verbal for <@${member.id}>. (**\`${infraction.id}\`**)${altNote}`);
    });
  }
}