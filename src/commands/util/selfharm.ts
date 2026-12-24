import type { Args, Command } from '@sapphire/framework';
import { EmbedBuilder, type Message } from 'discord.js';
import { Colors } from '../../lib/constants.js';
import { userError } from '../../lib/errors/userError.js';
import { sendDm } from '../../lib/moderation/modlog.js';
import { pickUser } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { sendTemp } from '../../lib/utils.js';

export class SelfHarmCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'selfharm',
      aliases: ['suicide', 'hotline'],
      category: 'util',
      description: 'Sends a member a suicide prevention message.',
      staffOnly: true,
      usage: 'selfharm [user]',
      examples: ['selfharm 1537241823267791008']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const user = await pickUser(args, 'send the resources to');

    if (user.bot) throw userError('You cannot send this to a bot.');

    const embed = new EmbedBuilder()
    .setColor(Colors.Warning)
    .setAuthor({ name: 'Suicide and Self-Harm Preventions' })
    .setTitle('We want you to know you are never alone.')
    .setDescription('__**Suicide/Self-Harm Immediate 24/7 Hotlines:**__\n[USA Suicide Hotline](https://988lifeline.org/)\nPhone Number: 988\n\n[International Suicide Hotlines](https://findahelpline.com)\nThese hotlines are made available to those that do not reside in the United States currently. Look up the number on the list that correlates to your residency and call it. It will connect you to your country\'s suicide hotline.')

    const delivered = await sendDm(user, embed);

    if (!delivered) throw userError('I cannot message this user.');

    await sendTemp(message, 'Resources sent.', 3000);
  }
}