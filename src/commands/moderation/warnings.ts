import type { Args, Command } from '@sapphire/framework';
import { EmbedBuilder, type Message, type User } from 'discord.js';
import { userError } from '../../lib/errors/userError.js';
import { TYPE_LABEL } from '../../lib/moderation/embeds.js';
import { isExpired, listInfractions } from '../../lib/moderation/infractions.js';
import { getExecutor, pickUser } from '../../lib/moderation/targets.js';
import { isStaff } from '../../lib/permissions.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { truncate, paginate } from '../../lib/utils.js';

const PER_PAGE = 10;

const TYPE_FILTERS = [
  { type: 'WARN', flags: ['w', 'warns', 'onlywarns'], label: 'warn' },
  { type: 'NOTE', flags: ['n', 'notes'], label: 'note' },
  { type: 'VERBAL', flags: ['v', 'verbals'], label: 'verbal' }
] as const;

type TypeFilter = (typeof TYPE_FILTERS)[number];

function selectInfractions<T extends { type: string; source: string }>(infractions: T[], automodOnly: boolean, selected: readonly TypeFilter[]): T[] {
  const kinds = new Set<string>(selected.map((filter) => filter.type));

  return infractions.filter(
    (infraction) => (!automodOnly || infraction.source === 'AUTOMOD') && (kinds.size === 0 || kinds.has(infraction.type))
  );
}

function describeFilters(automodOnly: boolean, selected: readonly TypeFilter[]): string {
  const parts = [automodOnly ? 'automod' : '', selected.map((filter) => filter.label).join('/')].filter(Boolean);

  return parts.length ? `${parts.join(' ')} ` : '';
}

async function moderatorNames(message: Message<true>, ids: string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();

  await Promise.all(
    [...new Set(ids)].map(async (id) => {
      const user = message.client.users.cache.get(id) ?? (await message.client.users.fetch(id).catch(() => null));

      names.set(id, user?.username ?? 'Unknown');
    })
  );

  return names;
}

export class WarningsCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'warnings',
      category: 'moderation',
      aliases: ['warns', 'modlogs', 'infractions', 'punishments', 'cases', 'h', 'hist', 'history'],
      description: "Shows a user's infractions.",
      flags: ['a', 'automod', 'n', 'notes', 'v', 'verbals', 'w', 'warns', 'onlywarns', 'hidemods', 'hm'],
      usage: 'warnings [user] [--automod] [--warns] [--notes] [--verbals] [--hidemods]',
      examples: ['warnings 1537241823267791008', 'warnings 1537241823267791008 --notes', 'warnings 1537241823267791008 --warns --verbals --hidemods']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const automodOnly = args.getFlags('a', 'automod');

    const hideModerators = args.getFlags('hidemods', 'hm');

    const selected = TYPE_FILTERS.filter((filter) => args.getFlags(...filter.flags));

    const staff = isStaff(await getExecutor(message));

    const target: User = args.finished ? message.author : await pickUser(args, 'view');

    if (!staff && target.id !== message.author.id) throw userError('You can only view your own infractions.');

    const all = await listInfractions(message.guild.id, target.id, true);

    const infractions = selectInfractions(all, automodOnly, selected);

    const filters = describeFilters(automodOnly, selected);

    const names = staff && !hideModerators ? await moderatorNames(message, infractions.map((infraction) => infraction.moderator_id)) : null;

    if (infractions.length === 0) {
      const who = target.id === message.author.id ? 'You have' : `${target.username} has`;

      await message.reply(`${who} no ${filters}strikes.`);

      return;
    }

    const pages: EmbedBuilder[] = [];

    for (let i = 0; i < infractions.length; i += PER_PAGE) {
      const embed = new EmbedBuilder()
        .setAuthor({ name: target.username, iconURL: target.displayAvatarURL() })
        .setDescription(`Showing all ${filters}infractions for <@${target.id}>.`);

      for (const infraction of infractions.slice(i, i + PER_PAGE)) {
        const moderator = names ? `Moderator: ${names.get(infraction.moderator_id)}` : 'Moderator: Hidden';

        const issued = `<t:${Math.floor(infraction.timestamp.getTime() / 1000)}:R>`;

        const expired = isExpired(infraction) ? ' *(expired)*' : '';

        embed.addFields({
          name: truncate(`ID: **\`${infraction.id}\`** | ${moderator}`, 256),
          value: truncate(`**${TYPE_LABEL[infraction.type]}** - ${infraction.reason} - ${issued}${expired}`, 1024)
        });
      }
      pages.push(embed);
    }

    await paginate(message, pages);
  }
}