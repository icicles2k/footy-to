import type { Args, Command } from '@sapphire/framework';
import { EmbedBuilder, PermissionFlagsBits, type Message } from 'discord.js';
import { Colors } from '../../lib/constants.js';
import { userError } from '../../lib/errors/userError.js';
import { sendToModLog } from '../../lib/moderation/modlog.js';
import { getExecutor } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { DAY, noop, sendTemp } from '../../lib/utils.js';

const MAX_AMOUNT = 100;
const BULK_DELETE_LIMIT_MS = 14 * DAY;

export class PurgeCommand extends FUCommands {
    public constructor(context: Command.LoaderContext) {
        super(context, {
            name: 'purge',
            aliases: ['clear', 'prune'],
            category: 'moderation',
            description: 'Deletes messages in a channel.',
            staffOnly: true,
            usage: 'purge [amount] <channel> <user>',
            examples: ['purge 20', 'purge 50 #general', 'purge 30 #general 1537241823267791008', 'purge 15 1537241823267791008']
        });
    }

    public override async messageRun(message: Message<true>, args: Args) {
        const executor = await getExecutor(message);

        const { guild } = message;

        if (args.finished) throw userError('You must provide a number of messages to delete.');

        const amountResult = await args.pickResult('integer', { minimum: 1, maximum: MAX_AMOUNT });

        if (amountResult.isErr()) throw userError(`You can only delete a max amount of ${MAX_AMOUNT} messages.`);

        const amount = amountResult.unwrap();

        let channel = message.channel;

        if (!args.finished) {
            const channelResult = await args.pickResult('channel');

            if (channelResult.isOk()) {
                const picked = channelResult.unwrap();

                if (picked.isDMBased() || !picked.isTextBased() || picked.guildId !== guild.id) {
                    throw userError('That is not a text channel in this server.');
                }

                channel = picked;
            }
        }

        let filterUserId: string | null = null;

        if (!args.finished) {
            const userResult = await args.pickResult('user');

            if (userResult.isErr()) throw userError('Invalid ID. This user may not be in the server.');

            filterUserId = userResult.unwrap().id;
        }

        const targetChannel = channel;
        if (!('bulkDelete' in targetChannel)) throw userError('I cannot delete messages in that channel.');

        if (!targetChannel.permissionsFor(executor)?.has(PermissionFlagsBits.ViewChannel)) {
            throw userError('You cannot view that channel.');
        }

        const me = guild.members.me ?? (await guild.members.fetchMe());

        const botPermissions = targetChannel.permissionsFor(me);

        if (
            !botPermissions?.has([
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.ReadMessageHistory,
                PermissionFlagsBits.ManageMessages
            ])
        ) {
            throw userError('I do not have permission to delete messages.');
        }

        await message.delete().catch(noop);

        const cutoff = Date.now() - BULK_DELETE_LIMIT_MS + 60_000;
        const recent = await targetChannel.messages.fetch({ limit: MAX_AMOUNT });
        const toDelete = recent
            .filter((candidate) => !candidate.pinned && candidate.createdTimestamp > cutoff)
            .filter((candidate) => (filterUserId ? candidate.author.id === filterUserId : true))
            .first(amount);

        if (toDelete.length === 0) {
            throw userError('There are no messages for me to delete.');
        }

        const deleted = await targetChannel.bulkDelete(toDelete, true);
        const count = deleted.size;

        await sendTemp(message, `Delete **\`${count}\`** message${count === 1 ? '' : 's'} in <#${targetChannel.id}>.`, 3000);

        await sendToModLog(
            message.guild,
            new EmbedBuilder()
                .setColor(Colors.Error)
                .addFields(
                    { name: 'Action', value: 'Messages Purged' },
                    { name: 'Moderator', value: `<@${message.author.id}> (${message.author.id})`, inline: true },
                    { name: 'Channel', value: `<#${targetChannel.id}> (${targetChannel.id})`, inline: true },
                    { name: 'Messages', value: `**\`${String(count)}\`**` }
                )
        );
    }
}