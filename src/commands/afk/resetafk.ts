import type { Args, Command } from '@sapphire/framework';
import type { Message } from 'discord.js';
import { clearAfk, clearAllAfk, getAfk } from '../../lib/afk.js';
import { userError } from '../../lib/errors/userError.js';
import { adminOnly } from '../../lib/moderation/guards.js';
import { pickUser } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { noop } from '../../lib/utils.js';

export class ResetAfkCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'resetafk',
      category: 'afk',
      description: "Removes a user's AFK status.",
      staffOnly: true,
      flags: ['all'],
      usage: 'resetafk <user>',
      examples: ['resetafk 792168652563808306', 'resetafk --all']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const guildId = message.guild.id;

    if (args.getFlags('all')) {
      const executor = await adminOnly(message);

      if (!executor) return;

      const count = await clearAllAfk(guildId);

      await message.delete().catch(noop);

      await message.channel.send(`Cleared **\`${count}\`** AFK status${count == 1 ? '' : 'es'}.`);
      
      return;
    }

    const user = await pickUser(args, 'reset the AFK of');

    if (!getAfk(guildId, user.id)) throw userError('This user is not AFK.');

    await clearAfk(guildId, user.id);

    await message.delete().catch(noop);

    await message.channel.send(`Removed the AFK status for <@${user.id}>.`);
  }
}