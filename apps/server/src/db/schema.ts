import { sqliteTable, text } from 'drizzle-orm/sqlite-core';

// Minimal base schema: a key/value table for app-level metadata. It gives the
// template one real migration so "migrations apply to an empty DB" is tested.
// Feature tables go in their own schema*.ts files next to this one.
export const appMeta = sqliteTable('app_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
