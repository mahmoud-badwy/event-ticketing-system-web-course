import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import QRCode from 'qrcode';
import { preview } from 'vite';
import { createApp } from '../backend/src/app.js';
import { models, User, Event, TicketType, Booking, Ticket } from '../backend/src/models/index.js';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE_PATH || 'playwright');
const uri = new URL(process.env.TEST_MONGODB_URI || '');
assert.equal(uri.protocol, 'mongodb:');
assert(['127.0.0.1', 'localhost'].includes(uri.hostname) && !uri.username && !uri.password && uri.searchParams.get('replicaSet'), 'Browser tests require an isolated local replica set');
const dbName = 'eventline_browser_test_' + randomUUID().replaceAll('-', '');
const evidence = process.env.BROWSER_EVIDENCE_DIR || resolve('browser-evidence');
mkdirSync(evidence, { recursive: true });
const orgUrl = 'http://localhost:5173';
const attendeeUrl = 'http://localhost:5174';
const apiUrl = 'http://localhost:5000/api';
const secret = 'local-browser-test-only-secret-at-least-32';
const organizerEmail = 'host@example.test';
const attendeeEmail = 'guest@example.test';
const password = 'browser-fixture-123';
const hasBookings = existsSync(new URL('../backend/src/routes/bookings.js', import.meta.url));
const hasEngagement = existsSync(new URL('../backend/src/routes/eventEngagement.js', import.meta.url));
const errors = [];
let browser, server, orgPreview, attendeePreview;
const close = httpServer => httpServer ? new Promise(resolve => httpServer.close(() => resolve())) : Promise.resolve();

async function viewportCheck(page, label) {
  for (const width of [360, 740, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
    assert(dimensions.scroll <= dimensions.width + 1, `${label} overflows at ${width}px: ${JSON.stringify(dimensions)}`);
    assert(await page.getByRole('heading', { level: 1 }).first().isVisible(), `${label} heading not visible`);
    if (width === 360 || width === 1440) await page.screenshot({ path: resolve(evidence, `${label}-${width}.png`), fullPage: true });
  }
}

async function register(page, url, name, email) {
  await page.goto(url + '/signup');
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Email address').fill(email);
  await page.locator('input[name=password]').fill(password);
  await viewportCheck(page, name.toLowerCase() + '-signup');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await page.getByRole('heading', { name: `Welcome, ${name}.` }).waitFor();
  await viewportCheck(page, name.toLowerCase() + '-dashboard');
}

async function loginAndLogout(page, url, name, email) {
  await page.reload();
  await page.getByRole('heading', { name: `Welcome, ${name}.` }).waitFor();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('**/login');
  await page.goto(url + '/dashboard');
  await page.waitForURL('**/login');
  await page.getByLabel('Email address').fill(email);
  await page.locator('input[name=password]').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('heading', { name: `Welcome, ${name}.` }).waitFor();
}

async function createPublishedEvent(page, title) {
  await page.goto(orgUrl + '/events/new');
  await page.getByLabel('Event title').fill(title);
  await page.getByLabel('Description').fill('Browser verification event');
  await page.getByLabel('Category').fill('Music');
  await page.getByLabel('Date and time').fill(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  await page.getByLabel('Venue').fill('Test venue');
  await page.getByLabel('Image URL').fill('https://example.test/event.png');
  await page.getByRole('button', { name: 'Create draft event' }).click();
  await page.getByRole('heading', { name: title, exact: true }).waitFor();
  assert(await page.getByRole('button', { name: 'Publish event' }).isDisabled());
  const form = page.getByRole('form', { name: 'Add ticket type' });
  await form.getByLabel('Name', { exact: true }).fill('General');
  await form.getByLabel('Price (EGP)').fill('150.50');
  await form.getByLabel('Quantity').fill('10');
  await form.getByRole('button', { name: 'Add ticket type' }).click();
  await page.getByRole('cell', { name: 'General', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Publish event' }).click();
  await page.getByText('Event published.', { exact: true }).waitFor();
  return page.url().split('/').pop();
}

// Test-only booking fixture, not a substitute for booking checkout. Uses the same
// shared models and inventory guard so the real engagement API can be exercised.
async function issueTicket(eventId, attendeeId) {
  return mongoose.connection.transaction(async session => {
    await Event.updateOne({ _id: eventId }, { $inc: { inventoryVersion: 1 } }, { session });
    const type = await TicketType.findOneAndUpdate(
      { eventId, remainingQuantity: { $gte: 1 } },
      { $inc: { remainingQuantity: -1 } }, { session, new: true }
    );
    assert(type);
    const [booking] = await Booking.create([{
      attendeeId, eventId, idempotencyKey: randomUUID(), requestHash: 'a'.repeat(64),
      items: [{ ticketTypeId: type._id, name: type.name, quantity: 1, unitPriceMinor: type.priceMinor }], totalMinor: type.priceMinor
    }], { session });
    const [ticket] = await Ticket.create([{ bookingId: booking._id, ticketTypeId: type._id }], { session });
    return ticket;
  });
}

try {
  await mongoose.connect(uri.href, { dbName });
  for (const model of models) await model.init();
  const app = createApp({ jwtSecret: secret, origins: [orgUrl, attendeeUrl] });
  server = await new Promise(resolve => { const listener = app.listen(5000, '127.0.0.1', () => resolve(listener)); });
  orgPreview = await preview({ root: resolve('organizer-app'), preview: { host: 'localhost', port: 5173, strictPort: true } });
  attendeePreview = await preview({ root: resolve('attendee-app'), preview: { host: 'localhost', port: 5174, strictPort: true } });
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
    // Isolated synthetic camera for the start/stop lifecycle test, not fake QR decoding.
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'UTC' });
  // Deterministic test image only; all application API requests go to real Express/MongoDB.
  await context.route('https://example.test/event.png', route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#5145C9"/><text x="320" y="185" fill="white" font-size="40" text-anchor="middle">Eventline</text></svg>'
  }));
  const organizer = await context.newPage();
  const attendee = await context.newPage();
  for (const page of [organizer, attendee]) page.on('pageerror', error => errors.push(error.message));
  await register(organizer, orgUrl, 'Host', organizerEmail);
  await register(attendee, attendeeUrl, 'Guest', attendeeEmail);
  await loginAndLogout(organizer, orgUrl, 'Host', organizerEmail);
  await loginAndLogout(attendee, attendeeUrl, 'Guest', attendeeEmail);

  const eventId = await createPublishedEvent(organizer, 'Browser event');
  await organizer.getByLabel('Event title').fill('Browser event edited');
  await organizer.getByRole('button', { name: 'Save changes' }).click();
  await organizer.getByRole('heading', { name: 'Browser event edited', exact: true }).waitFor();
  await viewportCheck(organizer, 'events-manage-event');
  await organizer.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My events' }).click();
  await organizer.getByRole('cell', { name: 'Browser event edited', exact: true }).waitFor();
  await viewportCheck(organizer, 'events-event-list');
  const cancelledId = await createPublishedEvent(organizer, 'Cancellation test');
  await organizer.getByRole('button', { name: 'Cancel event…' }).click();
  await organizer.getByLabel('Reason shown to attendees (optional)').fill('Browser test cancellation');
  await organizer.getByRole('button', { name: 'Confirm cancellation' }).click();
  await organizer.getByText(/This event was cancelled on/).waitFor();
  assert.equal((await Event.findById(cancelledId)).status, 'cancelled');

  const token = await attendee.evaluate(() => sessionStorage.getItem('ticketing:attendee:token'));
  const forbidden = await attendee.request.get(apiUrl + '/events/mine', { headers: { Authorization: 'Bearer ' + token } });
  assert.equal(forbidden.status(), 403);
  assert.equal(await attendee.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My events' }).count(), 0);

  if (existsSync(new URL('../backend/src/routes/attendeeEvents.js', import.meta.url))) {
    await attendee.getByRole('navigation',{name:'Main'}).getByRole('link',{name:'Browse events'}).click();
    await attendee.getByRole('link',{name:'Browser event edited',exact:true}).waitFor();
    await attendee.getByRole('searchbox').fill('nothing-matches');
    await attendee.getByRole('button',{name:'Search',exact:true}).click();
    await attendee.getByRole('heading',{name:'No events match your search'}).waitFor();
    await attendee.getByRole('searchbox').fill('Browser event');
    await attendee.getByRole('button',{name:'Search',exact:true}).click();
    await attendee.getByRole('link',{name:'Browser event edited',exact:true}).waitFor();
    await viewportCheck(attendee,'discovery-discovery');
    await attendee.getByRole('link',{name:'Browser event edited',exact:true}).click();
    await attendee.getByLabel('Add a comment').fill('Browser test comment');
    await attendee.getByRole('button',{name:'Post comment'}).click();
    await attendee.getByText('Browser test comment',{exact:true}).waitFor();
    app.locals.summarizeComments = async texts => ({summary:'Browser test summary',count:texts.length});
    await attendee.getByRole('button',{name:'Generate AI summary'}).click();
    await attendee.getByText('Browser test summary',{exact:true}).waitFor();
    delete app.locals.summarizeComments;
    await viewportCheck(attendee,'discovery-detail');
  }
  if (hasBookings) {
    // booking: book through the real checkout page, see the tickets, cancel once, organizer sees the attendee list.
    await attendee.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My bookings' }).click();
    await attendee.getByText('You have no bookings yet.', { exact: false }).waitFor();
    await attendee.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Browse events' }).click();
    await attendee.getByRole('link', { name: 'Browser event edited', exact: true }).click();
    await attendee.getByRole('link', { name: 'Book tickets', exact: true }).click();
    await attendee.getByRole('heading', { name: 'Browser event edited', exact: true }).waitFor();
    await attendee.getByLabel('Quantity of General').fill('2');
    await attendee.getByText('Total: EGP 301.00').waitFor();
    await viewportCheck(attendee, 'bookings-checkout');
    await attendee.getByRole('button', { name: 'Confirm booking' }).click();
    await attendee.getByText('Your booking is confirmed: 2 ticket(s), total EGP 301.00.').waitFor();
    assert.equal((await TicketType.findOne({ eventId })).remainingQuantity, 8);
    await attendee.getByRole('link', { name: 'View my bookings and tickets' }).click();
    await attendee.getByRole('heading', { name: 'My bookings', exact: true }).waitFor();
    await attendee.getByRole('list', { name: 'Tickets' }).waitFor();
    assert.equal(await attendee.getByRole('list', { name: 'Tickets' }).getByRole('listitem').count(), 2);
    await viewportCheck(attendee, 'bookings-my-bookings');
    attendee.once('dialog', dialog => dialog.accept());
    await attendee.getByRole('button', { name: 'Cancel booking' }).click();
    await attendee.getByText('Booking cancelled. Your tickets were released.').waitFor();
    await attendee.getByText('cancelled', { exact: true }).first().waitFor();
    assert.equal(await attendee.getByRole('button', { name: 'Show QR code' }).count(), 0);
    assert.equal((await TicketType.findOne({ eventId })).remainingQuantity, 10);
    await organizer.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Bookings and attendees' }).click();
    await organizer.getByRole('row').filter({ hasText: 'Browser event edited' }).getByRole('link', { name: 'View attendees' }).click();
    await organizer.getByRole('cell', { name: attendeeEmail, exact: true }).waitFor();
    await viewportCheck(organizer, 'bookings-attendee-list');
    const otherBookings = await attendee.request.get(apiUrl + '/bookings/organizer/events/' + eventId, { headers: { Authorization: 'Bearer ' + token } });
    assert.equal(otherBookings.status(), 403);
  }

  if (hasEngagement) {
    const person = await User.findOne({ email: attendeeEmail });
    let ticket;
    if (hasBookings) {
      const type = await TicketType.findOne({eventId});
      const response = await attendee.request.post(apiUrl + '/bookings', {headers:{Authorization:'Bearer '+token},data:{eventId,items:[{ticketTypeId:String(type._id),quantity:1}],idempotencyKey:randomUUID()}});
      assert.equal(response.status(),201);
      ticket = (await response.json()).booking.tickets[0];
    } else ticket = await issueTicket(eventId, person._id);
    await Event.updateOne({ _id: eventId }, { $set: { startsAt: new Date(Date.now() - 60000) } });
    await organizer.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Check-in and no-shows' }).click();
    await organizer.getByLabel('Event', { exact: true }).selectOption(eventId);
    // Real QR generation in the attendee portal and decoding in the organizer portal.
    await attendee.goto(attendeeUrl + '/bookings');
    const ticketRow = attendee.getByRole('listitem').filter({ hasText: ticket.code });
    await ticketRow.getByRole('button', { name: 'Show QR code' }).click();
    const qr = ticketRow.getByRole('img', { name: 'Ticket QR code for check-in' });
    await qr.waitFor();
    const qrSource = await qr.getAttribute('src');
    assert(qrSource.startsWith('data:image/png;base64,'));
    const ticketImage = { name: 'ticket.png', mimeType: 'image/png', buffer: Buffer.from(qrSource.split(',')[1], 'base64') };
    await viewportCheck(attendee, 'engagement-ticket-qr');

    await organizer.bringToFront();
    await organizer.getByRole('button', { name: 'Start QR scanner' }).click();
    const video = organizer.locator('video');
    await video.waitFor();
    await organizer.waitForFunction(() => document.querySelector('video')?.srcObject?.getVideoTracks().some(track => track.readyState === 'live'));
    const track = await video.evaluateHandle(element => element.srcObject.getVideoTracks()[0]);
    await organizer.getByRole('button', { name: 'Stop QR scanner' }).click();
    await organizer.waitForFunction(cameraTrack => cameraTrack.readyState === 'ended', track);
    await track.dispose();

    const invalidQr = await QRCode.toDataURL('https://example.test/not-a-ticket');
    await organizer.getByLabel('Scan QR image').setInputFiles({ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from(invalidQr.split(',')[1], 'base64') });
    await organizer.getByText('Enter or scan a valid Eventline ticket code (64 hexadecimal characters).', { exact: true }).waitFor();
    assert.equal((await Ticket.findById(ticket._id)).status, 'valid');

    const isCheckInResponse = response => response.url().endsWith(`/event-engagement/organizer/events/${eventId}/check-in`) && response.request().method() === 'POST';
    const [qrResponse] = await Promise.all([
      organizer.waitForResponse(isCheckInResponse),
      organizer.getByLabel('Scan QR image').setInputFiles(ticketImage)
    ]);
    assert.equal(qrResponse.status(), 200);
    await organizer.getByText(/Ticket checked in at/).waitFor();
    await attendee.reload();
    await attendee.getByRole('listitem').filter({ hasText: ticket.code }).getByText('used', { exact: true }).waitFor();
    assert.equal(await attendee.getByRole('listitem').filter({ hasText: ticket.code }).getByRole('button', { name: 'Show QR code' }).count(), 0);
    // Both repeated QR scans and the existing manual entry must reject a used ticket.
    const [duplicateQrResponse] = await Promise.all([
      organizer.waitForResponse(isCheckInResponse),
      organizer.getByLabel('Scan QR image').setInputFiles(ticketImage)
    ]);
    assert.equal(duplicateQrResponse.status(), 409);
    await organizer.getByText('Ticket has already been used or cancelled', { exact: true }).waitFor();
    await organizer.getByLabel('Ticket code').fill(ticket.code);
    await organizer.getByRole('button', { name: 'Check in', exact: true }).click();
    await organizer.getByText('Ticket has already been used or cancelled', { exact: true }).waitFor();
    await viewportCheck(organizer, 'engagement-check-in');
    assert.equal((await Ticket.findById(ticket._id)).status, 'used');
    await attendee.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Ratings and reports' }).click();
    const article = attendee.locator('article').filter({ has: attendee.getByRole('heading', { name: 'Browser event edited', exact: true }) });
    await article.getByLabel('Your rating').selectOption('5');
    await article.getByRole('button', { name: 'Save rating' }).click();
    await article.getByText('Rating saved.').waitFor();
    await article.getByLabel('Report reason').selectOption('misrepresentation');
    await article.getByLabel('Details (optional)').fill('Test-only report');
    await article.getByRole('button', { name: 'Report organizer' }).click();
    await article.getByText('Organizer report submitted.').waitFor();
    await viewportCheck(attendee, 'engagement-feedback');
    assert.equal(await organizer.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My events' }).count(), 1);
  }
  assert.deepEqual(errors, []);
  console.log('Browser checks passed: accounts, real event operations, authorization, responsive layouts' + (hasBookings ? ', booking checkout, cancellation and attendee list' : '') + (hasEngagement ? ', QR and manual check-in and feedback.' : '.'));
} finally {
  await browser?.close();
  await Promise.all([close(orgPreview?.httpServer), close(attendeePreview?.httpServer), close(server)]);
  if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
