import type { Args, Command } from '@sapphire/framework';
import { EmbedBuilder, type Message } from 'discord.js';
import { Colors } from '../../lib/constants.js';
import { sendDm } from '../../lib/moderation/modlog.js';
import { assertCanModerate, getExecutor, pickMember } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { noop, randomCode, truncate } from '../../lib/utils.js';

export class ModerateCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'moderate',
      aliases: ['mod', 'modnick'],
      category: 'moderation',
      description: "Moderates a target's nickname.",
      staffOnly: true,
      usage: 'moderate [user] <reason>',
      examples: ['moderate 1537241823267791008']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const executor = await getExecutor(message);

    const member = await pickMember(args, message.guild, 'moderate the nickname of');

    assertCanModerate(executor, member, "moderate the nickname of", 'manageable');

    const reason = (await args.restResult('string')).unwrapOr('').trim();

    const moderatedNickname = `Moderated Nickname ${randomCode(7)}`;

    await member.setNickname(
      moderatedNickname,
      truncate(`Nickname moderated by ${message.author.username}${reason ? `: ${reason}` : ''}`, 512)
    );

    await message.delete().catch(noop);

    await message.channel.send(`Moderated name to \`${moderatedNickname}\`.`);

    await sendDm(
      member.user,
      new EmbedBuilder()
        .setColor(Colors.Black)
        .setAuthor({ name: 'Nickname Moderated', iconURL: member.displayAvatarURL() })
        .setDescription(
          `Your nickname has been moderated in ${message.guild.name}. If you would like to change it, you can do so through **Edit Per-server Profile**.`
        )
        .addFields({
          name: 'Possible Reasons',
          value:
            '- Your name was not typeable on a standard English QWERTY keyboard.\n- Your name contained words that are not suitable for the server.\n- Your name was not mentionable.'
        })
    );
  }
}