// Run the actual backend summary implementation using synthetic comments only.
// Usage from repository root: node --env-file=backend/.env scripts/test-gemini-summary.mjs
import { summarizeComments } from '../backend/src/services/commentSummary.js';
process.env.GEMINI_DEBUG = '1';
try {
  const result = await summarizeComments(['Amazing event','Great organization','The venue was crowded']);
  console.log('Gemini smoke test passed:', result);
} catch (error) {
  console.error('Gemini smoke test failed:', { status: error.status });
  process.exitCode = 1;
}
