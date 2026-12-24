import type { Args, Command } from '@sapphire/framework';
import { type Message } from 'discord.js';
import { actorFromUser, Note } from '../../lib/moderation/actions.js';
import { assertCanModerate, getExecutor, pickMember, pickReason } from '../../lib/moderation/targets.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { withLock, announce } from '../../lib/utils.js';
import { findAlts } from '../../lib/moderation/alts.js';

export class NoteCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'note',
      description: 'Creates a note for a target.',
      category: 'moderation',
      staffOnly: true,
      aliases: ['n'],
      usage: 'note [user] [reason]',
      examples: ['note 792168652563808306 spamming']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const executor = await getExecutor(message);

    const member = await pickMember(args, message.guild, 'note');

    assertCanModerate(executor, member, 'note', null);

    const reason = await pickReason(args);

    await withLock(`note:${member.id}`, 'note', async () => {
      const infraction = await Note({
        guild: message.guild,
        member,
        actor: actorFromUser(message.author),
        reason
      });

      const alts = await findAlts(message.guild.id, member.id).catch(() => []);
      const altNote = alts.length ? `\n-# This target has the following alts registered: ${alts.slice(0, 3).map((id) => `<@${id}>`).join(', ')}${alts.length > 3 ? ` and +${alts.length - 3}` : ''}` : '';

      await announce(message, `Created a note for <@${member.id}>. (**\`${infraction.id}\`**)${altNote}`);
    });
  }
}