import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { mayanEdms } from '../src';
import { actions, operations } from '../src/lib/actions';
import { fileActions } from '../src/lib/files';
import { triggers } from '../src/lib/triggers';

const entries = readFileSync('COVERAGE.md', 'utf8')
  .split('\n')
  .filter((line) => /^\| (GET|PATCH|POST|DELETE|PUT) \|/.test(line))
  .map((line) => {
    const [, method, path, mapping, permission, evidence] = line
      .split('|')
      .map((v) => v.trim().replaceAll('`', ''));
    return { method, path, mapping, permission, evidence };
  });
const routes = entries.map(({ method, path }) => method + ' /api/v4/' + path).sort();

function normalize(path: string) {
  return path
    .replace(/\{\w+\}/g, ':')
    .replace('objects/documents/document/', 'objects/:/:/')
    .replace('documents.documentsearchresult/', ':/');
}

it('maps each stock operation exactly once and keeps the catalog aligned', () => {
  expect(entries).toHaveLength(409);
  expect(new Set(routes).size).toBe(routes.length);
  const named = new Map<string, string>();
  for (const { method, path, mapping, permission, evidence } of entries) {
    expect(permission).toBeTruthy();
    if (mapping.startsWith('Excluded · ')) {
      expect(evidence).toBe('—');
      continue;
    }
    if (mapping === 'Custom API Call') {
      expect(evidence).toBe('Schema');
      continue;
    }
    expect(['Live', 'Unit']).toContain(evidence);
    for (const action of mapping.split(', ')) {
      if (action === 'connection') continue;
      expect(mayanEdms.getAction(action), action).toBeDefined();
      named.set(action, method + ' ' + normalize(path));
    }
  }
  for (const op of operations)
    expect(named.get(op.name), op.name).toBe(op.method + ' ' + normalize(op.path));
  // These two steps manage existing resources without adding a route.
  const helpers = ['wait_for_document', 'custom_api_call'];
  expect([...named.keys(), ...helpers].sort()).toEqual(Object.keys(mayanEdms.actions()).sort());
});

const schemaPath = process.env['MAYAN_SCHEMA'];
it.runIf(schemaPath)('matches a supplied stock OpenAPI document by exact path and method', () => {
  if (!schemaPath) throw new Error('Provide the saved OpenAPI document.');
  const schema: { paths: Record<string, object> } = JSON.parse(readFileSync(schemaPath, 'utf8'));
  const documented = Object.entries(schema.paths).flatMap(([path, methods]) =>
    Object.keys(methods)
      .filter((method) =>
        ['get', 'put', 'post', 'patch', 'delete', 'head', 'options', 'trace'].includes(method)
      )
      .map((method) => method.toUpperCase() + ' ' + path)
  );
  expect(routes).toEqual(documented.sort());
});

it('ships credential-free examples with resolvable editor mappings', () => {
  for (const template of ['intake', 'event', 'list']) {
    const example = JSON.parse(readFileSync('examples/mayan-' + template + '.json', 'utf8'));
    for (let step = example.flows[0].trigger; step; step = step.nextAction) {
      const { input, qadamName, actionName, triggerName, propertySettings } = step.settings;
      expect(input).not.toHaveProperty('auth');
      if (triggerName === 'catch_webhook') {
        expect(input).toMatchObject({ authType: 'hmac', authFields: { hmacSecret: '' } });
      }
      if (qadamName !== '@aiqadam/qadam-mayan-edms') continue;
      const entry = actionName ? mayanEdms.getAction(actionName) : mayanEdms.getTrigger(triggerName);
      expect(entry).toBeDefined();
      for (const [key, value] of Object.entries(input)) {
        const prop = entry?.props[key];
        expect(prop, key).toBeDefined();
        if (typeof value === 'string' && value.startsWith('{{') && prop?.type === 'DROPDOWN') {
          expect(propertySettings[key]).toEqual({ type: 'DYNAMIC' });
        }
      }
    }
  }
});

it('includes the English editor catalog and consistent translated labels', () => {
  function catalog(name: string): Record<string, string> {
    return JSON.parse(readFileSync('src/i18n/' + name + '.json', 'utf8'));
  }
  const english = catalog('translation');
  for (const entry of [...actions, ...fileActions, ...triggers]) {
    expect(english[entry.displayName]).toBe(entry.displayName);
    expect(english[entry.description]).toBe(entry.description);
    for (const prop of Object.values(entry.props))
      expect(english[prop.displayName]).toBe(prop.displayName);
  }
  const labels = Object.keys(catalog('ru')).sort();
  for (const locale of ['ru', 'kk', 'uz']) {
    const translations = catalog(locale);
    expect(Object.keys(translations).sort()).toEqual(labels);
    for (const key of labels) {
      expect(english[key]).toBeTruthy();
      expect(translations[key].trim()).toBeTruthy();
    }
  }
});
