import { test } from 'node:test';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';

test('combined deployment serves both portal routes without masking API errors', async () => {
  const root = mkdtempSync(join(tmpdir(), 'eventline-portals-'));
  const attendee = join(root, 'attendee');
  const organizer = join(root, 'organizer');
  try {
    mkdirSync(attendee); mkdirSync(organizer);
    writeFileSync(join(attendee, 'index.html'), '<h1>Attendee</h1>');
    writeFileSync(join(organizer, 'index.html'), '<h1>Organizer</h1>');
    const app = createApp({ jwtSecret: 'test-only-secret-at-least-32-characters', portalDirs: { attendee, organizer } });
    await request(app).get('/events/example').expect(200, /Attendee/);
    await request(app).get('/organizer/events/example').expect(200, /Organizer/);
    await request(app).get('/api/unknown').expect(404).expect('Content-Type', /json/);
    await request(app).get('/api/health').set('Origin', 'https://not-allowed.example').expect(403);
    await request(app).post('/api/auth/attendee/login').set('Host', 'eventline.example').set('Origin', 'http://eventline.example').send({}).expect(400);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
