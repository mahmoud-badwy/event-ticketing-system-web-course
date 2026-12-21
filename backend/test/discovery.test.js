import { randomUUID } from 'node:crypto';
import { summarizeComments } from '../src/services/commentSummary.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { Event } from '../src/models/index.js';

const app = createApp({ jwtSecret: 'test-only-secret-at-least-32-characters', origins: [] });

test('discovery endpoints need a token', async () => {
  const url = '/api/attendee/events/507f1f77bcf86cd799439011';
  await request(app).get('/api/attendee/events').expect(401);
  await request(app).get('/api/attendee/events/categories').expect(401);
  await request(app).get(url).expect(401);
  await request(app).get(`${url}/comments`).expect(401);
  await request(app).post(`${url}/comments`).send({ text: 'hi' }).expect(401);
});

test('real MongoDB: list, search, filter, detail and comments', { skip: !process.env.TEST_MONGODB_URI }, async () => {
  await mongoose.connect(process.env.TEST_MONGODB_URI, { dbName: `eventline_discovery_test_${randomUUID().replaceAll('-', '')}` });
  try {
    const fields = { name: 'Test user', password: 'password123' };
    const organizer = (await request(app).post('/api/auth/organizer/register').send({ ...fields, email: 'org@example.com' }).expect(201)).body;
    const attendee = (await request(app).post('/api/auth/attendee/register').send({ ...fields, email: 'att@example.com' }).expect(201)).body;
    const as = user => ({ Authorization: `Bearer ${user.token}` });
    const inDays = n => new Date(Date.now() + n * 86400000);
    const base = { organizerId: organizer.user._id, description: 'A great evening', venue: 'Cairo Opera House', imageUrl: 'https://example.com/a.jpg' };
    const jazz = await Event.create({ ...base, title: 'Jazz Night', category: 'music', startsAt: inDays(10), status: 'published' });
    await Event.create({ ...base, title: 'Dev Summit', category: 'tech', startsAt: inDays(20), status: 'published' });
    const draft = await Event.create({ ...base, title: 'Secret Draft', category: 'music', startsAt: inDays(10) });
    await Event.create({ ...base, title: 'Cancelled Gig', category: 'music', startsAt: inDays(10), status: 'cancelled', cancelledAt: new Date() });
    const old = await Event.collection.insertOne({ ...base, organizerId: new mongoose.Types.ObjectId(organizer.user._id), title: 'Old Show', category: 'music', startsAt: inDays(-5), status: 'published', createdAt: new Date(), updatedAt: new Date() });

    await request(app).get('/api/attendee/events').set(as(organizer)).expect(403);
    const all = await request(app).get('/api/attendee/events').set(as(attendee)).expect(200);
    assert.deepEqual(all.body.events.map(e => e.title), ['Jazz Night', 'Dev Summit']);
    assert.deepEqual(all.body.pagination, { page: 1, limit: 20, hasMore: false });
    const first = await request(app).get('/api/attendee/events?limit=1').set(as(attendee)).expect(200);
    assert.deepEqual(first.body.events.map(e => e.title), ['Jazz Night']);
    assert.equal(first.body.pagination.hasMore, true);
    const found = await request(app).get('/api/attendee/events?q=jazz').set(as(attendee)).expect(200);
    assert.deepEqual(found.body.events.map(e => e.title), ['Jazz Night']);
    const tech = await request(app).get('/api/attendee/events?category=TECH').set(as(attendee)).expect(200);
    assert.deepEqual(tech.body.events.map(e => e.title), ['Dev Summit']);
    const none = await request(app).get('/api/attendee/events?q=nothing-matches').set(as(attendee)).expect(200);
    assert.deepEqual(none.body.events, []);
    await request(app).get('/api/attendee/events?category[$ne]=x').set(as(attendee)).expect(400);
    await request(app).get('/api/attendee/events?from=2026-02-31').set(as(attendee)).expect(400);
    await request(app).get('/api/attendee/events?page=abc').set(as(attendee)).expect(400);
    await request(app).get('/api/attendee/events?sort=price').set(as(attendee)).expect(400);
    await request(app).get(`/api/attendee/events/${jazz._id}`).set(as(attendee)).expect(200);
    await request(app).get(`/api/attendee/events/${draft._id}`).set(as(attendee)).expect(404);
    await request(app).get(`/api/attendee/events/${old.insertedId}`).set(as(attendee)).expect(404);
    await request(app).get(`/api/attendee/events/${old.insertedId}/comments`).set(as(attendee)).expect(404);

    const url = `/api/attendee/events/${jazz._id}/comments`;
    await request(app).post(url).set(as(attendee)).send({ text: '   ' }).expect(400);
    await request(app).post(url).set(as(attendee)).send({ text: 'hi', authorId: organizer.user._id }).expect(400);
    await request(app).post(url).set(as(organizer)).send({ text: 'hi' }).expect(403);
    const created = await request(app).post(url).set(as(attendee)).send({ text: 'Amazing band' }).expect(201);
    assert.equal(created.body.comment.author, 'Test user');
    await request(app).post(url).set(as(attendee)).send({ text: 'Second comment' }).expect(201);
    const listed = await request(app).get(url).set(as(attendee)).expect(200);
    assert.deepEqual(listed.body.comments.map(c => c.text), ['Second comment', 'Amazing band']);
    app.locals.summarizeComments = async texts => ({summary:'Test summary',count:texts.length});
    const summary = await request(app).get(url+'/summary').set(as(attendee)).expect(200);
    assert.equal(summary.body.count,2);
    await request(app).get(url+'/summary').set(as(organizer)).expect(403);
    delete app.locals.summarizeComments;
    const paged = await request(app).get(`${url}?limit=1&page=2`).set(as(attendee)).expect(200);
    assert.deepEqual(paged.body.comments.map(c => c.text), ['Amazing band']);
    assert.equal(paged.body.pagination.hasMore, false);
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});

test('AI summary bounds input, handles missing key and provider errors', async () => {
  assert.deepEqual(await summarizeComments([], {apiKey:''}), {summary:null,count:0});
  await assert.rejects(summarizeComments(['hello'],{apiKey:''}), e=>e.status===503);
  await assert.rejects(summarizeComments(['hello'],{apiKey:'test',logger:{warn(){}},fetchImpl:async()=>({ok:false,status:429,json:async()=>({error:{status:'RESOURCE_EXHAUSTED',code:429}})})}), e=>e.status===502);
  const result = await summarizeComments(Array(40).fill('x'.repeat(2000)),{apiKey:'test',model:'gemini-3.5-flash',fetchImpl:async(url,options)=>{
    assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent');
    assert.equal(options.headers['x-goog-api-key'], 'test');
    assert.equal(JSON.parse(options.body).generationConfig.maxOutputTokens,4096);
    const body=JSON.parse(options.body); const rows=JSON.parse(body.contents[0].parts[0].text);
    assert.equal(rows.length,30); assert.equal(rows[0].length,1000);
    return {ok:true,json:async()=>({candidates:[{content:{parts:[{thought:true,text:'internal'},{text:'Sample summary'}]}}]})};
  }});
  assert.deepEqual(result,{summary:'Sample summary',count:30});
});

test('Gemini diagnostics distinguish quota, timeout, token exhaustion and safety without leaking inputs', async () => {
  const logs = [];
  const logger = {warn: (...args) => logs.push(args), info: (...args) => logs.push(args)};
  const secret = 'private-test-key';
  const comment = 'private-comment-text';
  const cases = [
    [{ok:false,status:429,json:async()=>({error:{status:'RESOURCE_EXHAUSTED',code:429,message:secret}})}, 'PROVIDER_HTTP_ERROR'],
    [{ok:true,status:200,json:async()=>({candidates:[{finishReason:'MAX_TOKENS'}],usageMetadata:{thoughtsTokenCount:4096}})}, 'TOKEN_BUDGET_EXHAUSTED'],
    [{ok:true,status:200,json:async()=>({promptFeedback:{blockReason:'SAFETY'}})}, 'CONTENT_BLOCKED'],
    [{ok:true,status:200,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{thought:true,text:comment}]}}]})}, 'EMPTY_SUMMARY']
  ];
  for (const [response,reason] of cases) {
    await assert.rejects(summarizeComments([comment],{apiKey:secret,model:'models/gemini-3.6-flash',logger,fetchImpl:async()=>response}), e=>e.status===502);
    assert.equal(logs.at(-1)[1].reason,reason);
  }
  await assert.rejects(summarizeComments([comment],{apiKey:secret,logger,fetchImpl:async()=>{throw new DOMException(secret,'TimeoutError');}}), e=>e.status===502);
  assert.equal(logs.at(-1)[1].reason,'TIMEOUT');
  assert.ok(!JSON.stringify(logs).includes(secret));
  assert.ok(!JSON.stringify(logs).includes(comment));
  assert.equal(logs[0][1].providerStatus,'RESOURCE_EXHAUSTED');
  assert.equal(logs[0][1].httpStatus,429);
});
