process.env.NODE_ENV = 'test';
process.env.PORT = '5000';
process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/testdb';
process.env.DIRECT_URL = 'postgresql://postgres:postgres@localhost:5432/testdb';
process.env.JWT_SECRET = 'test-access-secret-minimum-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters-long';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.GEMINI_API_KEY = '';

import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { AIService, StoredEmbedding } from '../src/services/ai.service';

afterEach(() => AIService.setClientForTests(undefined));

function mockClient(reply: unknown, vector = new Array<number>(768).fill(0.02)) {
  return {
    models: {
      generateContent: async () => ({ text: JSON.stringify(reply) }),
      embedContent: async () => ({ embeddings: [{ values: vector }] }),
    },
  } as any;
}

test('realistic road complaint is classified, grounded, and flagged for human review', async () => {
  AIService.setClientForTests(null);
  const result = await AIService.analyzeComplaint(
    'Deep pothole on Oak Street',
    'A deep pothole on Oak Street is forcing cyclists into traffic. Please repair it soon.'
  );
  assert.equal(result.predictedCategory, 'Roads and Infrastructure');
  assert.equal(result.recommendedPriority, 'High');
  assert.equal(result.sentiment, 'Negative');
  assert.equal(result.needsFastHumanAttention, true);
  assert.ok(result.confidence > 0 && result.confidence <= 1);
  assert.equal(result.provider, 'local-heuristic-v1');
  assert.match(result.summary, /Oak Street/);
  assert.equal(result.fallbackUsed, true);
});

test('critical electrical hazard receives a reasoned advisory rather than an action', async () => {
  AIService.setClientForTests(null);
  const result = await AIService.analyzeComplaint(
    'Exposed live wire near the school',
    'A live power wire is hanging at child height outside the school entrance.'
  );
  assert.equal(result.predictedCategory, 'Electricity');
  assert.equal(result.recommendedPriority, 'Critical');
  assert.match(result.priorityReason, /safety/i);
  assert.equal(result.needsFastHumanAttention, true);
});

test('unclear complaints return Needs Review instead of a confident guessed category', async () => {
  AIService.setClientForTests(null);
  const result = await AIService.analyzeComplaint('Please look into this', 'Something is wrong around here and it is unpleasant.');
  assert.equal(result.predictedCategory, 'Needs Review');
  assert.ok(result.confidence < 0.5);
});

test('provider output is schema-checked and non-extractive summaries fall back to source text', async () => {
  AIService.setClientForTests(mockClient({
    predictedCategory: 'Water Supply', confidence: 0.94, recommendedPriority: 'High',
    priorityReason: 'The reported leak may disrupt an essential service.',
    departmentRecommendation: 'Water Department',
    summary: 'A citywide water crisis damaged homes across the entire district.',
    sentiment: 'Negative', needsFastHumanAttention: true,
  }));
  const title = 'Water main leak on Pine Avenue';
  const description = 'A water main leak is flooding Pine Avenue. Residents have no water this morning.';
  const result = await AIService.analyzeComplaint(title, description);
  assert.equal(result.provider, 'google-gemini');
  assert.equal(result.predictedCategory, 'Water Supply');
  assert.equal(result.summary, `${title}. ${description.split('. ')[0]}.`);
  assert.equal(result.summary.includes('citywide'), false);
});

test('invalid provider JSON results in a validated local fallback', async () => {
  AIService.setClientForTests({ models: { generateContent: async () => ({ text: '{"confidence": 9000}' }) } } as any);
  const result = await AIService.analyzeComplaint('Broken streetlight', 'The lamp post bulb is out near the park.');
  assert.equal(result.fallbackUsed, true);
  assert.equal(result.predictedCategory, 'Streetlights');
  assert.ok(result.confidence >= 0 && result.confidence <= 1);
});

test('Gemini embeddings validate provider vectors and keep a local comparison vector', async () => {
  AIService.setClientForTests(mockClient({}));
  const embedding = await AIService.generateEmbedding('A burst water pipe flooded a road.');
  assert.equal(embedding.provider, 'google-gemini');
  assert.equal(embedding.values.length, 768);
  assert.equal(embedding.fallbackValues.length, 256);
});

test('duplicate suggestions combine semantic similarity, category, and proximity for admin review only', () => {
  const embedding: StoredEmbedding = { provider: 'google-gemini', model: 'embed', values: [1, 0], fallbackValues: [1, 0] };
  const results = AIService.rankDuplicateCandidates({
    complaint: { category: 'Drainage', predictedCategory: 'Drainage', latitude: 12.9716, longitude: 77.5946, embedding },
    candidates: [
      {
        id: 'possible', complaintNumber: 'CC-2026-00000001', title: 'Waterlogging at Oak Junction', category: 'Drainage', status: 'In Progress',
        latitude: 12.9717, longitude: 77.5947,
        aiEmbedding: { provider: 'google-gemini', model: 'embed', values: [1, 0], fallbackValues: [1, 0] },
      },
      {
        id: 'unrelated', complaintNumber: 'CC-2026-00000002', title: 'Broken streetlight', category: 'Streetlights', status: 'Submitted',
        latitude: 13.08, longitude: 77.7,
        aiEmbedding: { provider: 'google-gemini', model: 'embed', values: [0, 1], fallbackValues: [0, 1] },
      },
    ],
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].id, 'possible');
  assert.equal(results[0].reviewStatus, 'PENDING_REVIEW');
  assert.ok(results[0].similarity > 0.99);
});

test('image analysis returns Unknown when the AI provider is unavailable', async () => {
  AIService.setClientForTests(null);
  const result = await AIService.analyzeImage('data:image/jpeg;base64,ZmFrZQ==');
  assert.equal(result.detectedIssue, null);
  assert.equal(result.confidence, 0);
});
