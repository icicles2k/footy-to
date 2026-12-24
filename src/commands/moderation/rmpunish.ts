import type { Args, Command } from '@sapphire/framework';
import { EmbedBuilder, type Message } from 'discord.js';
import { Colors } from '../../lib/constants.js';
import { userError } from '../../lib/errors/userError.js';
import { deleteAllForUser, deleteInfraction, findInfraction, listInfractions } from '../../lib/moderation/infractions.js';
import { liftPunishment } from '../../lib/moderation/lift.js';
import { sendDm } from '../../lib/moderation/modlog.js';
import { getExecutor, pickUser } from '../../lib/moderation/targets.js';
import { isAdmin } from '../../lib/permissions.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { noop, sendTemp, confirmPrompt } from '../../lib/utils.js';

export class RemoveInfractionCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'rmpunish',
      aliases: ['rminfraction', 'removeinfraction', 'removepunish'],
      category: 'moderation',
      description: 'Removes an infraction.',
      staffOnly: true,
      flags: ['all', 'silent'],
      usage: 'rmpunish [id]',
      examples: ['rmpunish 5086576770970996325']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const { guild, client } = message;

    const all = args.getFlags('all');

    const silent = args.getFlags('silent');

    const senior = isAdmin(await getExecutor(message));

    if (all) {
      if (!senior) throw userError('You cannot remove all infractions.');

      const user = await pickUser(args, 'remove infractions from');

      const infractions = await listInfractions(guild.id, user.id, true);

      if (infractions.length === 0) throw userError('This user has no strikes.');

      const confirmed = await confirmPrompt(message, `Running this command will permanently delete **\`${infractions.length}\`** infraction${infractions.length === 1 ? '' : 's'}. Are you sure you want to continue?`);

      if (!confirmed) return sendTemp(message, 'Cancelled.', 2000);

      const lifted = new Set<string>();

      for (const infraction of infractions) {
        const result = await liftPunishment(guild, infraction, `All infractions removed by ${message.author.username}`);

        if (result === 'unmuted' || result === 'unbanned' || result === 'failed') lifted.add(result);
      }

      const count = await deleteAllForUser(guild.id, user.id);

      await message.delete().catch(noop);

      await message.channel.send(`Removed **\`${count}\`** infraction${count === 1 ? '' : 's'}.`);

      if (!silent) {
        await sendDm(
          user,
          new EmbedBuilder()
            .setColor(Colors.Success)
            .setAuthor({ name: client.user.username, iconURL: client.user.displayAvatarURL() })
            .setTitle(`Your infractions were removed in ${guild.name}.`)
            .setDescription(`**\`${count}\`** infraction${count === 1 ? '' : 's'} ${count === 1 ? 'was' : 'were'} removed from your data. If you have any queries about other punishments, please DM an Admin.`)
        );
      }

      return;
    }

    if (args.finished) throw userError('You must provide an infraction ID.');

    const id = await args.pick('string');

    const infraction = await findInfraction(guild.id, id);
    if (!infraction) throw userError('No infraction was found with this ID.');

    if (!senior) {
      const confirmed = await confirmPrompt(message, 'Running this command will permanently delete this infraction. If you have been given permission from a higher up, press Confirm within **`30 seconds`**.');

      if (!confirmed) return sendTemp(message, 'Cancelled or timed out.', 2000);
    }

    await liftPunishment(guild, infraction, `Infraction ${infraction.id} removed by ${message.author.username}`);

    await deleteInfraction(infraction.id);

    await message.channel.send('Infraction removed.');

    if (!silent) {
      const user = await client.users.fetch(infraction.user_id).catch(() => null);
      
      if (user) {
        await sendDm(
          user,
          new EmbedBuilder()
            .setColor(Colors.Success)
            .setAuthor({ name: client.user.username, iconURL: client.user.displayAvatarURL() })
            .setTitle(`One of your infractions was removed in ${guild.name}.`)
            .addFields({ name: 'ID', value: `**\`${infraction.id}\`**` })
        );
      }
    }
  }
}