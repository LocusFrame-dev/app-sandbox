import { defineConfig } from 'drizzle-kit';

// Schema files: apps/server/src/db/schema*.ts only. Migrations: apps/server/drizzle/ only.
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema*.ts',
  out: './drizzle',
});
