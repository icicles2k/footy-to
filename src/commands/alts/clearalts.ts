import type { Args, Command } from '@sapphire/framework';
import { EmbedBuilder, type Message } from 'discord.js';
import { Colors } from '../../lib/constants.js';
import { userError } from '../../lib/errors/userError.js';
import { clearAlts } from '../../lib/moderation/alts.js';
import { adminOnly } from '../../lib/moderation/guards.js';
import { sendToModLog } from '../../lib/moderation/modlog.js';
import { pickUser } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { noop } from '../../lib/utils.js';

export class ClearAltsCommand extends FUCommands {
    public constructor(context: Command.LoaderContext) {
        super(context, {
            name: 'clearalts',
            category: 'alts',
            description: 'Clears all alts.',
            staffOnly: true,
            usage: 'clearalts [user]',
            examples: ['clearalts 792168652563808306']
        });
    }

    public override async messageRun(message: Message<true>, args: Args) {
        const executor = await adminOnly(message);

        if (!executor) return;

        const user = await pickUser(args, 'clear the alts of');

        const count = await clearAlts(message.guild.id, user.id);

        if (count === 0) throw userError(`<@${user.id}> has no alt accounts linked.`);

        await message.delete().catch(noop);

        await message.channel.send(`Removed **\`${count}\`** alt${count === 1 ? '' : 's'}.`);

        await sendToModLog(
            message.guild,
            new EmbedBuilder()
                .setColor(Colors.Error)
                .addFields(
                    { name: 'Action', value: 'Alts Cleared' },
                    { name: 'User', value: `<@${user.id}> (${user.id})`, inline: true },
                    { name: 'Moderator', value: `<@${message.author.id}> (${message.author.id})`, inline: true },
                    { name: 'Alts', value: `**\`${String(count)}\`**` }
                )
        );
    }
}