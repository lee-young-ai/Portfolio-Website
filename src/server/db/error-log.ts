import type { D1Binding } from '../types';

export async function logError(db: D1Binding, source: string, message: string): Promise<void> {
  await db.prepare('INSERT INTO error_log (source, message) VALUES (?, ?)').bind(source, message).run();
}
