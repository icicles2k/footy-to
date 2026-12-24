import type { Args, Command } from '@sapphire/framework';
import { EmbedBuilder, type Message } from 'discord.js';
import { pickUser } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { Colors } from '../../lib/constants.js';

export class AvatarCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'avatar',
      aliases: ['av'],
      category: 'util',
      description: 'Returns the avatar of a user.',
      usage: 'avatar <user>',
      examples: ['avatar 1537241823267791008']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const target = args.finished ? message.author : await pickUser(args, 'look up');

    const embed = new EmbedBuilder()
    .setColor(Colors.Error)
      .setAuthor({ name: `${target.username}`, iconURL: target.displayAvatarURL() })
      .setImage(target.displayAvatarURL({ size: 4096 }));

    await message.channel.send({ embeds: [embed] });
  }
}