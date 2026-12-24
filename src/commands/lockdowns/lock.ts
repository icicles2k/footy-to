import type { Args, Command } from '@sapphire/framework';
import { EmbedBuilder, type Message } from 'discord.js';
import { Colors, max_reason_length } from '../../lib/constants.js';
import { userError } from '../../lib/errors/userError.js';
import { isLockable, lockChannel } from '../../lib/moderation/channelLock.js';
import { sendToModLog } from '../../lib/moderation/modlog.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { noop, withLock, confirmPrompt } from '../../lib/utils.js';

export class LockCommand extends FUCommands {
    public constructor(context: Command.LoaderContext) {
        super(context, {
            name: 'lock',
            category: 'lockdowns',
            description: 'Locks a channel.',
            staffOnly: true,
            flags: ['server'],
            usage: 'lock <channel> <reason> [--server]',
            examples: ['lock', 'lock #general Raid in progress', 'lock --server Raid in progress']
        });
    }

    public override async messageRun(message: Message<true>, args: Args) {
        const { guild } = message;

        const wholeServer = args.getFlags('server');

        let target = message.channel;

        if (!wholeServer) {
            const picked = await args.pickResult('guildTextChannel');

            if (picked.isOk()) target = picked.unwrap();
        }

        const reasonResult = await args.restResult('string');

        const reason = reasonResult.isOk() ? reasonResult.unwrap().trim() : '';

        if (reason.length > max_reason_length) throw userError('Your reason is too long.');

        const auditReason = `Locked by ${message.author.username}${reason ? `: ${reason}` : ''}`.slice(0, 500);

        const notice = new EmbedBuilder()
            .setAuthor({ name: `${message.guild.client.user.username}`, iconURL: `${message.guild.client.user.displayAvatarURL()}` })
            .setColor(Colors.Error)
            .setTitle('Channel Locked')
            .setDescription(`${wholeServer ? 'The server' : 'This channel'} was locked by a staff member, **you are not muted!** More information will be sent shortly.`)
            .addFields(
                { name: 'Reason', value: reason || 'No reason' }
            )

        if (!wholeServer) {
            if (!isLockable(target)) throw userError('That channel cannot be locked.');

            const channel = target;
            const status = await message.reply('Locking channel..');

            const result = await withLock(`lock:${target.id}`, 'lock', () => lockChannel(guild, target as never, message.author.id, auditReason));

            if (result !== 'locked') {
                await status.delete().catch(noop);

                if (result === 'already') throw userError('That channel is already locked.');
                if (result === 'unavailable') throw userError('I cannot lock that channel.');
                if (result === 'failed') throw userError('Failed to lock this channel.');
            }

            await status.reply('Channel has been locked!').catch(noop);

            await channel.send({ embeds: [notice] }).catch(noop);

            if (target.id !== message.channel.id) {
                await message.channel.send(`Locked <#${target.id}>.`).catch(noop);
            }

            await message.delete().catch(noop);

            await sendToModLog(
                message.guild,
                new EmbedBuilder()
                    .setColor(Colors.Error)
                    .addFields(
                        { name: 'Action', value: 'Channel Locked' },
                        { name: 'Moderator', value: `<@${message.author.id}> (${message.author.id})`, inline: true },
                        { name: 'Channel', value: `<@${target.id}> (${target.id})`, inline: true },
                        { name: 'Reason', value: reason || 'No reason' }
                    )
            );

            return;
        }

        const confirmed = await confirmPrompt(message, 'Running this command means that the ENTIRE server will go on lockdown. Are you sure you want to continue?');

        if (!confirmed) {
            await message.channel.send('Cancelled.').catch(noop);

            return;
        }

        const status = await message.reply('Locking all channels..');

        const summary = await withLock(`lockdown:${guild.id}`, 'lockdown', async () => {
            const channels = (await guild.channels.fetch()).filter(isLockable);
            const counts = { locked: 0, skipped: 0, failed: 0 };

            for (const channel of channels.values()) {
                const result = await lockChannel(guild, channel, message.author.id, auditReason);

                if (result === 'locked') {
                    counts.locked++;

                    await channel.send({ embeds: [notice] }).catch(noop);
                } else if (result === 'already') counts.skipped++;

                else counts.failed++;
            }

            return counts;
        });

        await status.reply(`Locked all channels except **\`${summary.failed}\`**. (Missing Permissions)`).catch(noop);

        await sendToModLog(
            message.guild,
            new EmbedBuilder()
                .setColor(Colors.Error)
                .addFields(
                    { name: 'Action', value: 'Server Locked' },
                    { name: 'Moderator', value: `<@${message.author.id}> (${message.author.id})`, inline: true },
                    { name: 'Channels', value: `**\`${summary.locked}\`**`, inline: true },
                    { name: 'Reason', value: reason || 'No reason' }
                )
        );
    }
}