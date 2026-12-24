import type { Args, Command } from '@sapphire/framework';
import { EmbedBuilder, type Message } from 'discord.js';
import { Colors } from '../../lib/constants.js';
import { userError } from '../../lib/errors/userError.js';
import { findAlts, linkAlts } from '../../lib/moderation/alts.js';
import { sendToModLog } from '../../lib/moderation/modlog.js';
import { pickUser } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { noop } from '../../lib/utils.js';

export class AltCommand extends FUCommands {
    public constructor(context: Command.LoaderContext) {
        super(context, {
            name: 'alt',
            aliases: ['alts'],
            category: 'alts',
            description: 'Links an alt to a user.',
            staffOnly: true,
            usage: 'alt [user] [alt]',
            examples: ['alt 792168652563808306', 'alt 792168652563808306 1537241823267791008']
        });
    }

    public override async messageRun(message: Message<true>, args: Args) {
        const { guild } = message;
        const user = await pickUser(args, 'look up the alts of');

        if (!args.finished) {
            const other = await pickUser(args, 'link');

            if (other.id === user.id) throw userError('You cannot link an account to itself.');

            const linked = await linkAlts(guild.id, user.id, other.id, message.author.id);

            if (!linked) throw userError('Those accounts are already linked.');

            await message.delete().catch(noop);

            await message.channel.send(`Linked <@${other.id}> to <@${user.id}> as an alt.`);

            await sendToModLog(
                message.guild,
                new EmbedBuilder()
                    .setColor(Colors.Error)
                    .addFields(
                        { name: 'Action', value: 'Account Linked' },
                        { name: 'User', value: `<@${user.id}> (${user.id})` },
                        { name: 'Alt', value: `<@${other.id}> (${other.id})` }
                    )
            );

            return;
        }

        const alts = await findAlts(guild.id, user.id);

        if (alts.length === 0) throw userError(`<@${user.id}> has no alt accounts linked.`);

        const lines: string[] = [];

        for (const id of alts) {
            const inServer = await guild.members.fetch(id).then(() => true).catch(() => false);

            const banned = inServer ? false : await guild.bans.fetch({ user: id, force: true }).then(() => true).catch(() => false);

            const status = inServer ? 'in server' : banned ? 'banned' : 'not in server';

            lines.push(`<@${id}> (\`${id}\`): ${status}`);
        }

        await message.channel.send(`Alts of <@${user.id}>:\n-# ${lines.join(', ')}`);
    }
}