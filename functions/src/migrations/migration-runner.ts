/**
 * Migration Runner
 * Executes database migrations in order
 */

import { AppwriteMigrationRepository } from '../repositories/migration.repository';
import { Logger } from '../utils/logger';
import { ValidationError } from '../utils/errors';

export interface Migration {
  version: string;
  description: string;
  up: () => Promise<void>;
}

export class MigrationRunner {
  private migrationRepo: AppwriteMigrationRepository;
  private logger: Logger;

  constructor() {
    this.migrationRepo = new AppwriteMigrationRepository();
    this.logger = new Logger();
  }

  /**
   * Run all pending migrations
   */
  async runMigrations(migrations: Migration[]): Promise<void> {
    this.logger.info('Starting migration run', {
      totalMigrations: migrations.length,
    });

    // Get applied migrations
    const appliedMigrations = await this.migrationRepo.listAll();
    const appliedVersions = new Set(appliedMigrations.map((m) => m.version));

    // Sort migrations by version
    const sortedMigrations = migrations.sort((a, b) => {
      return a.version.localeCompare(b.version);
    });

    // Run pending migrations
    for (const migration of sortedMigrations) {
      if (appliedVersions.has(migration.version)) {
        this.logger.info('Migration already applied', {
          version: migration.version,
          description: migration.description,
        });
        continue;
      }

      this.logger.info('Running migration', {
        version: migration.version,
        description: migration.description,
      });

      try {
        // Run migration
        await migration.up();

        // Record migration as applied
        await this.migrationRepo.create({
          version: migration.version,
          description: migration.description,
        });

        this.logger.info('Migration completed', {
          version: migration.version,
        });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        this.logger.error('Migration failed', {
          version: migration.version,
          error: errorMessage,
        });

        // Don't continue if migration fails (prevent partial migrations)
        throw new ValidationError(
          `Migration ${migration.version} failed: ${errorMessage}`
        );
      }
    }

    this.logger.info('Migration run completed', {
      totalMigrations: migrations.length,
    });
  }

  /**
   * Get migration status
   */
  async getStatus(migrations: Migration[]): Promise<{
    applied: string[];
    pending: string[];
  }> {
    const appliedMigrations = await this.migrationRepo.listAll();
    const appliedVersions = new Set(appliedMigrations.map((m) => m.version));

    const allVersions = migrations.map((m) => m.version);
    const applied = allVersions.filter((v) => appliedVersions.has(v));
    const pending = allVersions.filter((v) => !appliedVersions.has(v));

    return { applied, pending };
  }
}

