import type { Command } from '@sapphire/framework';
import type { Message } from 'discord.js';
import { FUCommands } from '../../lib/structures/FUCore.js';

export class PingCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'ping',
      category: 'util',
      description: 'Returns the latency and websocket heartbeat.',
      staffOnly: true
    });
  }

  public override async messageRun(message: Message<true>) {
    const start = performance.now();
    const reply = await message.channel.send('Pinging...');

    const roundtrip = Math.round(performance.now() - start);
    const heartbeat = Math.round(message.client.ws.ping);

    await reply.edit(`Pong! (trip took **${roundtrip}ms**) (gateway latency: **${heartbeat}ms**)`);
  }
}