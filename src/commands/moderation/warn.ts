import type { Args, Command } from '@sapphire/framework';
import { type Message } from 'discord.js';
import { applyEscalation } from '../../lib/moderation/escalations.js';
import { actorFromUser, Warn } from '../../lib/moderation/actions.js';
import { assertCanModerate, getExecutor, pickMember, pickReason } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { withLock, announce } from '../../lib/utils.js';
import { findAlts } from '../../lib/moderation/alts.js';

export class WarnCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'warn',
      description: 'Warns a target.',
      category: 'moderation',
      staffOnly: true,
      aliases: ['w'],
      usage: 'warn [user] [reason]',
      examples: ['warn 792168652563808306 spamming']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const executor = await getExecutor(message);

    const member = await pickMember(args, message.guild, 'warn');

    assertCanModerate(executor, member, 'warn', null);

    const reason = await pickReason(args);

    await withLock(`warn:${member.id}`, 'warn', async () => {
      const infraction = await Warn({
        guild: message.guild,
        member,
        actor: actorFromUser(message.author),
        reason,
        expiresInDays: 30
      });

      const alts = await findAlts(message.guild.id, member.id).catch(() => []);
      const altNote = alts.length ? `\n-# This target has the following alts registered: ${alts.slice(0, 3).map((id) => `<@${id}>`).join(', ')}${alts.length > 3 ? ` and +${alts.length - 3}` : ''}` : '';

      await announce(message, `Warned <@${member.id}>. (**\`${infraction.id}\`**)${altNote}`);

      await applyEscalation(member, { id: message.client.user.id, name: message.client.user.username });
    });
  }
}