import type { Args, Command } from '@sapphire/framework';
import type { Message } from 'discord.js';
import { Colors } from '../../lib/constants.js';
import { userError } from '../../lib/errors/userError.js';
import { findInfraction, updateReason } from '../../lib/moderation/infractions.js';
import { sendDm } from '../../lib/moderation/modlog.js';
import { pickReason } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { truncate } from '../../lib/utils.js';
import { buildDmEmbed } from '../../lib/moderation/embeds.js';

export class ReasonCommand extends FUCommands {
    public constructor(context: Command.LoaderContext) {
        super(context, {
            name: 'reason',
            category: 'moderation',
            description: 'Changes the reason of an infraction.',
            staffOnly: true,
            usage: 'reason [id] <reason>',
            examples: ['reason 2926397003603988099 didi']
        });
    }

    public override async messageRun(message: Message<true>, args: Args) {
        const { guild, client } = message;

        if (args.finished) throw userError('You must provide an infraction ID.');

        const id = await args.pick('string');

        const newReason = await pickReason(args);

        const existing = await findInfraction(guild.id, id);

        if (!existing) throw userError('I could not find an infraction with that ID.');

        const infraction = await updateReason(existing.id, newReason);

        await message.channel.send(`Reason changed. (**\`${infraction.id}\`**)`);

        const user = await client.users.fetch(infraction.user_id).catch(() => null);

        if (user) {
            await sendDm(
                user,
                buildDmEmbed({
                    guild,
                    title: `Your reason was changed in ${guild.name}.`,
                    color: Colors.Success,
                    reason: truncate(newReason, 1000),
                    infractionId: infraction.id
                })
            );
        }
    }
}