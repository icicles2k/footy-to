import type { Args, Command } from '@sapphire/framework';
import { EmbedBuilder, type Message } from 'discord.js';
import { Colors } from '../../lib/constants.js';
import { env } from '../../lib/env.js';
import { userError } from '../../lib/errors/userError.js';
import { getExecutor } from '../../lib/moderation/targets.js';
import { isStaff } from '../../lib/permissions.js';
import { FUCommands, type CommandCategory } from '../../lib/structures/FUCore.js';

const CATEGORY_NAMES: Record<CommandCategory, string> = {
  util: 'Util',
  manager: 'Manager',
  moderation: 'Moderation',
  alts: 'Alts',
  lockdowns: 'Lockdowns',
  afk: 'Afk'
};

export class HelpCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'help',
      category: 'util',
      description: 'Shows all available commands.',
      usage: 'help <command>'
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const staff = isStaff(await getExecutor(message));

    const visibleToMembers = (command: FUCommands) =>
      command.name === 'help' || command.name === 'avatar' || command.name === 'membercount' || command.name === 'whois' || ((command.helpCategory === 'afk') && !command.staffOnly);

    const commands = [...this.container.stores.get('commands').values()].filter(
      (command): command is FUCommands => command instanceof FUCommands && (staff || visibleToMembers(command))
    );

    if (args.finished) {
      const embed = new EmbedBuilder()
        .setColor(Colors.Info)
        .setAuthor({ name: `${message.client.user.username}`, iconURL: message.client.user.displayAvatarURL() })
        .setFooter({ text: `Run "${env.prefix}help <command>" for information on a specific command.` });

      for (const category of Object.keys(CATEGORY_NAMES) as CommandCategory[]) {
        const names = commands
          .filter((command) => command.helpCategory === category)
          .map((command) => `**\`${command.name}\`**`)
          .sort();
        if (names.length > 0) embed.addFields({ name: CATEGORY_NAMES[category], value: names.join(', ') });
      }

      await message.channel.send({ embeds: [embed] });

      return;
    }

    const name = (await args.pick('string')).toLowerCase();
    const command = commands.find((candidate) => candidate.name === name || candidate.aliases.includes(name));

    if (!command) throw userError('This command does not exist.');

    const embed = new EmbedBuilder()
    .setColor(Colors.Error)
    .setAuthor({ name: `${message.client.user.username}`, iconURL: `${message.client.user.displayAvatarURL()}` })
    .setTitle(`${env.prefix}${command.name}`)
    .setDescription(command.description)

    const flags = command.options.flags;

    if (Array.isArray(flags) && flags.length > 0) {
      embed.addFields({ name: 'Flags', value: flags.map((flag) => `--${flag}`).join(', ') });
    }

    if (command.examples.length > 0) {
      embed.addFields({ name: command.examples.length === 1 ? 'Example' : 'Examples', value: command.examples.map((example) => `${env.prefix}${example}`).join('\n') });
    }

    if (command.usage) embed.addFields({ name: 'Usage', value: `${env.prefix}${command.usage}` });

    if (command.aliases.length > 0) embed.addFields({ name: 'Aliases', value: command.aliases.join(', ') });

    if (command.cooldown) {
      embed.addFields({ name: 'Cooldown', value: `${command.cooldown} seconds` });
    }

    await message.channel.send({ embeds: [embed] });
  }
}