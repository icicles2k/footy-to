import type { Args, Command } from '@sapphire/framework';
import { EmbedBuilder, type Message } from 'discord.js';
import { Colors, max_reason_length } from '../../lib/constants.js';
import { userError } from '../../lib/errors/userError.js';
import { forgetLock, isLockable, lockedChannelIds, unlockChannel } from '../../lib/moderation/channelLock.js';
import { sendToModLog } from '../../lib/moderation/modlog.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { noop, withLock, confirmPrompt } from '../../lib/utils.js';

export class UnlockCommand extends FUCommands {
    public constructor(context: Command.LoaderContext) {
        super(context, {
            name: 'unlock',
            category: 'lockdowns',
            description: 'Unlocks a channel.',
            staffOnly: true,
            flags: ['server'],
            usage: 'unlock <channel> <reason> [--server]',
            examples: ['unlock', 'unlock #general Raid over', 'unlock --server Raid over']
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

        const auditReason = `Unlocked by ${message.author.username}${reason ? `: ${reason}` : ''}`.slice(0, 500);

        const notice = new EmbedBuilder()
            .setAuthor({ name: guild.client.user.username, iconURL: guild.client.user.displayAvatarURL() })
            .setColor(Colors.Error)
            .setTitle(wholeServer ? 'Server Unlocked' : 'Channel Unlocked')
            .setDescription(`${wholeServer ? 'The server' : 'This channel'} was unlocked by a staff member.`)
            .addFields({ name: 'Reason', value: reason || 'No reason' });

        if (!wholeServer) {
            if (!isLockable(target)) throw userError('That channel cannot be unlocked.');

            const channel = target;
            const status = await message.reply('Unlocking channel..');

            const result = await withLock(`lock:${channel.id}`, 'lock', () => unlockChannel(guild, channel, auditReason));

            if (result !== 'unlocked') {
                await status.delete().catch(noop);

                if (result === 'not-locked') throw userError('That channel is not locked.');
                throw userError('Failed to unlock this channel.');
            }

            await status.reply('Channel has been unlocked!').catch(noop);

            await channel.send({ embeds: [notice] }).catch(noop);

            if (channel.id !== message.channel.id) {
                await message.channel.send(`Unlocked <#${channel.id}>.`).catch(noop);
            }

            await message.delete().catch(noop);

            await sendToModLog(
                guild,
                new EmbedBuilder()
                    .setColor(Colors.Error)
                    .addFields(
                        { name: 'Action', value: 'Channel Unlocked' },
                        { name: 'Moderator', value: `<@${message.author.id}> (${message.author.id})`, inline: true },
                        { name: 'Channel', value: `<#${channel.id}> (${channel.id})`, inline: true },
                        { name: 'Reason', value: reason || 'No reason' }
                    )
            );

            return;
        }

        if ((await lockedChannelIds(guild.id)).length === 0) throw userError('No channels are locked.');

        const confirmed = await confirmPrompt(message, 'This will unlock EVERY channel locked by this bot. Are you sure you want to continue?');

        if (!confirmed) {
            await message.channel.send('Cancelled.').catch(noop);

            return;
        }

        const status = await message.reply('Unlocking all channels..');

        const summary = await withLock(`lockdown:${guild.id}`, 'lockdown', async () => {
            const channels = await guild.channels.fetch();
            const counts = { unlocked: 0, failed: 0 };

            for (const id of await lockedChannelIds(guild.id)) {
                const channel = channels.get(id);

                if (!isLockable(channel)) {
                    await forgetLock(id);

                    continue;
                }

                const result = await unlockChannel(guild, channel, auditReason);

                if (result === 'unlocked') {
                    counts.unlocked++;

                    await channel.send({ embeds: [notice] }).catch(noop);
                } else if (result === 'failed') counts.failed++;
            }

            return counts;
        });

        const reply = summary.failed
            ? `Unlocked all channels except **\`${summary.failed}\`**. (Missing Permissions)`
            : 'Unlocked all channels!';

        await status.reply(reply).catch(noop);

        await sendToModLog(
            guild,
            new EmbedBuilder()
                .setColor(Colors.Error)
                .addFields(
                    { name: 'Action', value: 'Server Unlocked' },
                    { name: 'Moderator', value: `<@${message.author.id}> (${message.author.id})`, inline: true },
                    { name: 'Channels', value: `**\`${summary.unlocked}\`**`, inline: true },
                    { name: 'Reason', value: reason || 'No reason' }
                )
        );
    }
}