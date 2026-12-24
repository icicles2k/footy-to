import type { Args, Command } from '@sapphire/framework';
import { type Message } from 'discord.js';
import { userError } from '../../lib/errors/userError.js';
import { actorFromUser, Unban } from '../../lib/moderation/actions.js';
import { pickUser, pickReason } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { withLock, announce } from '../../lib/utils.js';
import { findAlts } from '../../lib/moderation/alts.js';

export class UnbanCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'unban',
      description: 'Unbans a target.',
      category: 'moderation',
      staffOnly: true,
      aliases: ['unbanish'],
      usage: 'unban [user] [reason]',
      examples: ['unban 792168652563808306 enough time passed']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const { guild } = message;

    const user = await pickUser(args, 'unban');
    const reason = await pickReason(args);

    const ban = await guild.bans.fetch({ user: user.id, force: true }).catch(() => null);

    if (!ban) throw userError('The target is not banned.');

    await withLock(`unban:${user.id}`, 'unban', async () => {
      const infraction = await Unban({
        guild,
        user,
        actor: actorFromUser(message.author),
        reason
      });

      const alts = await findAlts(message.guild.id, user.id).catch(() => []);
      const altNote = alts.length ? `\n-# This target has the following alts registered: ${alts.slice(0, 3).map((id) => `<@${id}>`).join(', ')}${alts.length > 3 ? ` and +${alts.length - 3}` : ''}` : '';

      await announce(message, `Unbanned <@${user.id}>. (**\`${infraction.id}\`**)${altNote}`);
    });
  }
}