/**
 * Singleton Appwrite client instance
 * Ensures we use a single client across all repositories
 */

import { Client, Databases } from 'node-appwrite';
import { getAppwriteConfig } from '../config/appwrite';

let client: Client | null = null;
let databases: Databases | null = null;

export function getAppwriteClient(): Client {
  if (!client) {
    const config = getAppwriteConfig();
    client = new Client()
      .setEndpoint(config.endpoint)
      .setProject(config.projectId)
      .setKey(config.apiKey);
  }
  return client;
}

export function getDatabases(): Databases {
  if (!databases) {
    databases = new Databases(getAppwriteClient());
  }
  return databases;
}

