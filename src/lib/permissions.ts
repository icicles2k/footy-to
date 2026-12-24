import type { GuildMember } from 'discord.js';
import { env } from './env.js';

function hasAnyRole(member: GuildMember, roleIds: readonly string[]): boolean {
    return roleIds.some((id) => member.roles.cache.has(id));
}

export function isManager(userId: string): boolean {
    return env.ownerId.includes(userId);
}

export function isAdmin(member: GuildMember): boolean {
    return isManager(member.id) || hasAnyRole(member, env.seniorStaffRoleIds);
}

export function isStaff(member: GuildMember): boolean {
    return (isAdmin(member) || hasAnyRole(member, env.staffRoleIds) || hasAnyRole(member, env.trialStaffRoleId));
}

export function isTrial(member: GuildMember): boolean {
    return !isAdmin(member) && hasAnyRole(member, env.trialStaffRoleId);
}