import type { Args, Command } from '@sapphire/framework';
import { type Message } from 'discord.js';
import { actorFromUser, Ban } from '../../lib/moderation/actions.js';
import { assertCanModerate, getExecutor, pickUser, pickReason } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { withLock, announce } from '../../lib/utils.js';
import { findAlts } from '../../lib/moderation/alts.js';
import { userError } from '../../lib/errors/userError.js';

export class KickCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'ban',
      description: 'Bans a target.',
      category: 'moderation',
      staffOnly: true,
      aliases: ['b', 'banish'],
      usage: 'ban [user] [reason]',
      examples: ['ban 792168652563808306 5 strikes']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const executor = await getExecutor(message);

    const { guild } = message;
    
    const user = await pickUser(args, 'ban');
    const member = await guild.members.fetch(user.id).catch(() => null);

    if (member) {
        assertCanModerate(executor, member, 'ban', 'bannable');
    } else if (user.id === executor.id) {
        throw userError('You cannot ban yourself.')
    }

    const reason = await pickReason(args);

    const existingBan = await guild.bans.fetch({ user: user.id, force: true }).catch(() => null);

    if (existingBan) throw userError('This target is already banned.');

    await withLock(`ban:${user.id}`, 'ban', async () => {
      const infraction = await Ban({
        guild,
        user,
        inGuild: member !== null,
        actor: actorFromUser(message.author),
        reason,
        deleteMessageSeconds: 24 * 60 * 60
      });

      const alts = await findAlts(message.guild.id, user.id).catch(() => []);
      const altNote = alts.length ? `\n-# This target has the following alts registered: ${alts.slice(0, 3).map((id) => `<@${id}>`).join(', ')}${alts.length > 3 ? ` and +${alts.length - 3}` : ''}` : '';

      await announce(message, `Banned <@${user.id}>. (**\`${infraction.id}\`**)${altNote}`);
    });
  }
}