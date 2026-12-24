import { Command, CommandOptionsRunTypeEnum, type PreconditionEntryResolvable } from '@sapphire/framework';

export type CommandCategory = 'util' | 'manager' | 'moderation' | 'alts' | 'lockdowns' | 'afk';

export interface FUCommandOptions extends Command.Options {
    category: CommandCategory;
    usage?: string;
    examples?: string[];
    staffOnly?: boolean;
    ownerOnly?: boolean;
    cooldown?: number;
}

export abstract class FUCommands extends Command {
    public readonly helpCategory: CommandCategory;
    public readonly usage?: string;
    public readonly examples: string[];
    public readonly staffOnly: boolean;
    public readonly ownerOnly: boolean;
    public readonly cooldown?: number;

    protected constructor(context: Command.LoaderContext, options: FUCommandOptions) {
        const preconditions: PreconditionEntryResolvable[] = [...(options.preconditions ?? [])];

        if (options.ownerOnly) preconditions.push('OwnerOnly');

        else if (options.staffOnly) preconditions.push('StaffOnly');

        if (options.cooldown) {
            preconditions.push({ name: 'SqliteCooldown', context: { seconds: options.cooldown } });
        }

        super(context, { runIn: CommandOptionsRunTypeEnum.GuildAny, ...options, preconditions });

        this.helpCategory = options.category;
        this.usage = options.usage;
        this.examples = options.examples ?? [];
        this.staffOnly = Boolean(options.staffOnly || options.ownerOnly);
        this.ownerOnly = Boolean(options.ownerOnly);
        this.cooldown = options.cooldown;
    }
}