import { Precondition, type Command, type PreconditionContext } from '@sapphire/framework';
import type { Message } from 'discord.js';
import { cooldowns } from '../lib/database/cooldowns.js';
import { isManager, isStaff } from '../lib/permissions.js';

export const OWNER_ONLY_IDENTIFIER = 'ownerOnly';
export const STAFF_ONLY_IDENTIFIER = 'staffOnly';
export const COOLDOWN_IDENTIFIER = 'sqliteCooldown';

export interface CooldownErrorContext {
  remaining: number;
}

export class OwnerOnlyPrecondition extends Precondition {
  public constructor(context: Precondition.LoaderContext) {
    super(context, { name: 'OwnerOnly' });
  }

  public override messageRun(message: Message) {
    return isManager(message.author.id) ? this.ok() : this.error({ identifier: OWNER_ONLY_IDENTIFIER });
  }
}

export class StaffOnlyPrecondition extends Precondition {
  public constructor(context: Precondition.LoaderContext) {
    super(context, { name: 'StaffOnly' });
  }

  public override async messageRun(message: Message) {
    if (isManager(message.author.id)) return this.ok();

    if (!message.inGuild()) return this.error({ identifier: STAFF_ONLY_IDENTIFIER });

    const member = message.member ?? (await message.guild.members.fetch(message.author.id).catch(() => null));

    return member && isStaff(member) ? this.ok() : this.error({ identifier: STAFF_ONLY_IDENTIFIER });
  }
}

export class SqliteCooldownPrecondition extends Precondition {
  public constructor(context: Precondition.LoaderContext) {
    super(context, { name: 'SqliteCooldown' });
  }

  public override messageRun(message: Message, command: Command, context: PreconditionContext) {
    const seconds = Number(context.seconds);

    if (!Number.isFinite(seconds) || seconds <= 0) return this.ok();

    const remaining = cooldowns.consume(command.name, message.author.id, seconds);

    if (remaining === 0) return this.ok();

    return this.error({ identifier: COOLDOWN_IDENTIFIER, context: { remaining } satisfies CooldownErrorContext });
  }
}

declare module '@sapphire/framework' {
  interface Preconditions {
    OwnerOnly: never;
    StaffOnly: never;
    SqliteCooldown: { seconds: number };
  }
}