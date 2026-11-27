import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../docs/', import.meta.url);
const spec = { openapi: '3.0.3', info: { title: 'Eventline API', version: '1.0.0' }, servers: [{ url: '/api' }], paths: {}, components: {} };
function merge(target, source, label) { for (const [key, value] of Object.entries(source || {})) { if (Object.hasOwn(target, key)) throw new Error(`Duplicate ${label}: ${key}`); target[key] = value; } }
for (const file of readdirSync(new URL('modules/', root)).filter(x => x.endsWith('.json')).sort()) {
 const part = JSON.parse(readFileSync(new URL(`modules/${file}`, root), 'utf8'));
 for (const [path, methods] of Object.entries(part.paths || {})) merge(spec.paths[path] ||= {}, methods, path);
 for (const [group, entries] of Object.entries(part.components || {})) merge(spec.components[group] ||= {}, entries, group);
}
writeFileSync(new URL('openapi.json', root), JSON.stringify(spec, null, 2) + '\n');
const schemaDir = new URL('schema-modules/', root);
const diagram = ['erDiagram', ...readdirSync(schemaDir).filter(x => x.endsWith('.mmd')).sort().map(x => readFileSync(new URL(x, schemaDir), 'utf8').trim())].join('\n');
writeFileSync(new URL('database-schema.md', root), '# Database schema (implemented modules)\n\n```mermaid\n' + diagram + '\n```\n');
console.log('Merged API and schema documentation');
