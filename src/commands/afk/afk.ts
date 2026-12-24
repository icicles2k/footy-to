import type { Args, Command } from '@sapphire/framework';
import type { Message } from 'discord.js';
import { MAX_AFK_REASON, setAfk } from '../../lib/afk.js';
import { userError } from '../../lib/errors/userError.js';
import { FUCommands } from '../../lib/structures/FUCore.js';

export class AfkCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'afk',
      category: 'afk',
      description: 'Sets you as AFK.',
      cooldown: 5,
      usage: 'afk <reason>',
      examples: ['afk', 'afk Eating dinner']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const result = await args.restResult('string');

    const reason = (result.isOk() ? result.unwrap() : '').replace(/\s+/g, ' ').trim() || 'AFK';

    if (reason.length > MAX_AFK_REASON) {
      throw userError('Your reason is too long.');
    }

    await setAfk(message.guild.id, message.author.id, reason);

    await message.reply({ content: `Marked you as AFK, reason: **${reason}**`, allowedMentions: { parse: [], repliedUser: false } });
  }
}