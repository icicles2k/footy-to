import type { Args, Command } from '@sapphire/framework';
import { EmbedBuilder, type Message } from 'discord.js';
import { Colors } from '../../lib/constants.js';
import { userError } from '../../lib/errors/userError.js';
import { sendToModLog } from '../../lib/moderation/modlog.js';
import { assertCanModerate, getExecutor, pickMember } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { noop } from '../../lib/utils.js';

export class AddRoleCommand extends FUCommands {
    public constructor(context: Command.LoaderContext) {
        super(context, {
            name: 'rmrole',
            category: 'moderation',
            description: 'Removes a role from a user.',
            staffOnly: true,
            usage: 'rmrole [user] [role]',
            examples: ['rmrole 1537241823267791008 Madridistas']
        });
    }

    public override async messageRun(message: Message<true>, args: Args) {
        const executor = await getExecutor(message);

        const member = await pickMember(args, message.guild, 'remove a role from');

        assertCanModerate(executor, member, 'remove a role from', 'manageable', { allowBots: true });

        if (args.finished) throw userError('You must provide a role to remove.');

        const roleResult = await args.restResult('role');

        if (roleResult.isErr()) throw userError('I cannot find that role.');

        const role = roleResult.unwrap();

        if (role.id === message.guild.id) throw userError('You cannot remove this role.');

        if (role.managed) throw userError('That role is managed by an integration.');

        if (!member.roles.cache.has(role.id)) throw userError(`This user does not have the **${role.name}** role.`);

        if (executor.id !== message.guild.ownerId && role.position >= executor.roles.highest.position) {
            throw userError('You cannot remove this role due to hierachy.');
        }

        if (!role.editable) {
            throw userError('I cannot remove this role due to hierachy.');
        }

        await member.roles.remove(role, `Role removed by ${message.author.username}`);

        await message.delete().catch(noop);

        await message.channel.send(`Removed the **${role.name}** role from <@${member.id}>.`);

        await sendToModLog(
            message.guild,
            new EmbedBuilder()
                .setColor(Colors.Error)
                .addFields(
                    { name: 'Action', value: 'Role Removed' },
                    { name: 'User', value: `<@${member.id}> (${member.id})`, inline: true },
                    { name: 'Moderator', value: `<@${message.author.id}> (${message.author.id})`, inline: true },
                    { name: 'Role', value: `<@&${role.id}> (${role.id})` }
                )
        );
    }
}