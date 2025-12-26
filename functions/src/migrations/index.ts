/**
 * Migration Registry
 * Register all migrations here
 */

import { Migration } from './migration-runner';
import { migration001 } from './001-initial-schema';

export const migrations: Migration[] = [
  migration001,
  // Add more migrations here as they are created
];

