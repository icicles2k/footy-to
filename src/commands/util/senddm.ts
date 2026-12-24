import type { Args, Command } from '@sapphire/framework';
import { EmbedBuilder, type Message } from 'discord.js';
import { Colors } from '../../lib/constants.js';
import { userError } from '../../lib/errors/userError.js';
import { sendDm } from '../../lib/moderation/modlog.js';
import { pickUser } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { noop } from '../../lib/utils.js';

const MAX_DM_LENGTH = 1800;

export class SendDmCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'senddm',
      aliases: ['dm'],
      category: 'util',
      description: 'Sends a target a private message.',
      staffOnly: true,
      usage: 'senddm [user] [message]',
      examples: ['senddm 1537241823267791008 you are close to being banned']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const user = await pickUser(args, 'message');

    if (user.bot) throw userError('You cannot send a message to a bot.');

    const result = await args.restResult('string');

    const text = result.isOk() ? result.unwrap().trim() : '';

    if (!text) throw userError('You must provide a message to send.');
    if (text.length > MAX_DM_LENGTH) throw userError('Your message is too long.');

    const guild = message.guild;

    const sent = await sendDm(
      user,
      new EmbedBuilder()
        .setColor(Colors.Error)
        .setAuthor({ name: `${message.client.user.username}`, iconURL: message.client.user.displayAvatarURL() })
        .setTitle(`You received a message from the ${guild.name} moderators.`)
        .setDescription(text)
    );

    await message.delete().catch(noop);

    if (!sent) throw userError('I cannot message this target.');

    await message.channel.send(`<@${user.id}>, check your DMs.`);
  }
}