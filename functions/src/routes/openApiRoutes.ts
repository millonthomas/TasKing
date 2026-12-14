import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import yaml from 'js-yaml';

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));

/**
 * Input: None.
 * Output: Parsed OpenAPI 3.1 JSON document object.
 * Goal: Load the canonical docs/openapi.yaml specification so AI agents and third-party tools can discover the API dynamically.
 */
function loadOpenApiSpecObject(): Record<string, unknown> {
  const candidates = [
    path.resolve(CURRENT_DIR, '../../../docs/openapi.yaml'),
    path.resolve(CURRENT_DIR, '../../docs/openapi.yaml')
  ];
  for (const candidatePath of candidates) {
    if (fs.existsSync(candidatePath)) {
      const rawYaml = fs.readFileSync(candidatePath, 'utf8');
      return yaml.load(rawYaml) as Record<string, unknown>;
    }
  }
  return {
    openapi: '3.1.0',
    info: { title: 'TasKing REST API', version: '1.0.0' },
    paths: {}
  };
}

/**
 * Input: None.
 * Output: Public Express Router exposing `/health` and `/openapi.json`.
 * Goal: Provide health check and machine-readable OpenAPI schema discovery for AI automation clients.
 */
export function createPublicDiscoveryRouter(): Router {
  const router = Router();
  const cachedSpec = loadOpenApiSpecObject();

  router.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'tasking-api',
      version: '1.0.0',
      timestamp: new Date().toISOString()
    });
  });

  router.get('/openapi.json', (_req, res) => {
    res.status(200).json(cachedSpec);
  });

  return router;
}
