import type { Args, Command } from '@sapphire/framework';
import type { Message } from 'discord.js';
import { userError } from '../../lib/errors/userError.js';
import { assertCanModerate, getExecutor, pickMember } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { noop } from '../../lib/utils.js';

export class NicknameCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'nickname',
      aliases: ['nick'],
      category: 'moderation',
      description: "Changes a user's nickname.",
      staffOnly: true,
      usage: 'nickname [user] <nickname>',
      examples: ['nickname 1537241823267791008 ewosii', 'nickname 1537241823267791008']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const executor = await getExecutor(message);

    const member = await pickMember(args, message.guild, 'change the nickname of');

    assertCanModerate(executor, member, 'change the nickname of', 'manageable', { allowBots: true });

    const nickname = (await args.restResult('string')).unwrapOr('').trim();

    if (nickname.length > 32) throw userError('Nickname is too long.');

    await member.setNickname(nickname || null, `Changed by ${message.author.username}`);
    await message.delete().catch(noop);

    await message.channel.send(
      nickname ? `Nickname set to \`${nickname}\`.` : `Nickname for **${member.user.username}** reset.`
    );
  }
}