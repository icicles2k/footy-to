import type { Command } from '@sapphire/framework';
import type { Message } from 'discord.js';
import { FUCommands } from '../../lib/structures/FUCore.js';

export class MemberCountCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'membercount',
      aliases: ['members'],
      category: 'util',
      description: 'Shows how many members are in the server.'
    });
  }

  public override async messageRun(message: Message<true>) {
    const members = await message.guild.members.fetch();
    const total = members.size;

    await message.reply(`There are currently ${total} members in **${message.guild.name}**!`);
  }
}