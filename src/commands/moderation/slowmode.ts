import type { Args, Command } from '@sapphire/framework';
import type { Message } from 'discord.js';
import { userError } from '../../lib/errors/userError.js';
import { getExecutor } from '../../lib/moderation/targets.js';
import { isTrial } from '../../lib/permissions.js';
import { FUCommands } from '../../lib/structures/FUCore.js';
import { sendTemp, confirmPrompt } from '../../lib/utils.js';

const MAX_SLOWMODE = 21_600;
const TRIAL_LIMIT = 45;

export class SlowmodeCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'slowmode',
      aliases: ['sm'],
      category: 'moderation',
      description: "Sets the slowmode of the current channel.",
      staffOnly: true,
      usage: 'slowmode <seconds>',
      examples: ['slowmode 30', 'slowmode +10', 'slowmode 0']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const { channel } = message;

    if (!('setRateLimitPerUser' in channel)) throw userError('Slowmode cannot be changed in this channel.');

    const current = channel.rateLimitPerUser ?? 0;
    const input = await args.pickResult('string');

    if (input.isErr()) {
      await channel.send(`The current slowmode is **${current}** ${current === 1 ? 'second' : 'seconds'}.`);

      return;
    }

    const text = input.unwrap();

    let seconds: number;

    if (/^[+-]\d+$/.test(text)) seconds = current + Number.parseInt(text, 10);

    else if (/^\d+$/.test(text)) seconds = Number.parseInt(text, 10);

    else throw userError('Please provide a valid number of seconds to set the slowmode to.');

    if (seconds < 0 || seconds > MAX_SLOWMODE) {
      throw userError(`The slowmode must be between 0 and ${MAX_SLOWMODE} seconds.`);
    }

    if (isTrial(await getExecutor(message)) && seconds > TRIAL_LIMIT) {
        const confirmed = await confirmPrompt(message, `You are restricted to \`${TRIAL_LIMIT} seconds\` as a trial moderator. If you've received permission from a higher up, press "Confirm" within \`30 seconds\`.`);

        if (!confirmed) return sendTemp(message, 'Cancelled or timed out.', 3000);
    }

    await channel.setRateLimitPerUser(seconds, `Slowmode changed by ${message.author.username}`);
    await channel.send(
      seconds === 0
        ? 'Slowmode has been turned off, good luck!'
        : `Slowmode set to \`${seconds}\` ${seconds === 1 ? 'second' : 'seconds'}.`
    );
  }
}