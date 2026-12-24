import { Events, Listener, UserError, type MessageCommandDeniedPayload, type MessageCommandErrorPayload } from '@sapphire/framework';
import { reportError } from '../lib/errors/reporter.js';
import { logger } from '../lib/logging/logger.js';
import { noop, formatDuration, sendTemp } from '../lib/utils.js';
import { COOLDOWN_IDENTIFIER, OWNER_ONLY_IDENTIFIER, STAFF_ONLY_IDENTIFIER, type CooldownErrorContext } from '../preconditions/access.js';

export class MessageCommandDeniedListener extends Listener<typeof Events.MessageCommandDenied> {
  public constructor(context: Listener.LoaderContext) {
    super(context, { name: 'messageCommandDenied', event: Events.MessageCommandDenied });
  }

  public override async run(error: UserError, { message, command }: MessageCommandDeniedPayload) {
    switch (error.identifier) {
      case STAFF_ONLY_IDENTIFIER:
      case OWNER_ONLY_IDENTIFIER:

        await message.delete().catch(noop);

        return;

      case COOLDOWN_IDENTIFIER: {
        const { remaining } = error.context as CooldownErrorContext;

        await sendTemp(message, `Command on cooldown. Try again in **${formatDuration(remaining)}**.`, 3000);

        return;
      }

      default:
        logger.debug(`${command.name} command denied for ${message.author.id}: ${error.identifier}`);
    }
  }
}

export class MessageCommandErrorListener extends Listener<typeof Events.MessageCommandError> {
  public constructor(context: Listener.LoaderContext) {
    super(context, { name: 'messageCommandError', event: Events.MessageCommandError });
  }

  public override async run(error: unknown, { message, command }: MessageCommandErrorPayload) {
    if (error instanceof UserError) {
      await sendTemp(message, error.message, 3000);

      return;
    }

    const errorId = await reportError(error, { command: command.name, message });

    await sendTemp(message, `An error occurred while running this command, please include this ID when reporting the bug: **\`${errorId}\`**.`, 30_000);
  }
}