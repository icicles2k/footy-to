import { Events, Listener, type ListenerErrorPayload } from '@sapphire/framework';
import { reportError } from '../lib/errors/reporter.js';

export class ListenerErrorListener extends Listener<typeof Events.ListenerError> {
  public constructor(context: Listener.LoaderContext) {
    super(context, { event: Events.ListenerError });
  }

  public override async run(error: unknown, { piece }: ListenerErrorPayload) {
    await reportError(error, { source: `listener:${piece.name}` });
  }
}