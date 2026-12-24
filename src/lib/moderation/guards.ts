import type { GuildMember, Message } from 'discord.js';
import { isAdmin } from '../permissions.js';
import { noop } from '../utils.js';
import { getExecutor } from './targets.js';

export async function adminOnly(message: Message<true>): Promise<GuildMember | null> {
  const executor = await getExecutor(message);

  if (isAdmin(executor)) return executor;

  await message.delete().catch(noop);
  
  return null;
}