# Gemini comment summary diagnostics

Configure the backend .env with GEMINI_API_KEY and GEMINI_MODEL. The default is gemini-3.6-flash, based on the successful provider response reported by the project owner. Set GEMINI_DEBUG=1 to log safe success metadata. Restart the backend after changing environment variables.

Run the same production service with synthetic comments, from the repository root:

```sh
node --env-file=backend/.env scripts/test-gemini-summary.mjs
```

This performs a real Gemini request and may consume API quota. Automated tests use mocks.

Failure logs are prefixed with [Gemini summary] and include a reason, model, duration, HTTP status, provider status/code, finish reason and token counts where available. No keys, raw response bodies, thought signatures, or comments are logged.

- PROVIDER_HTTP_ERROR: check the HTTP and provider status (429 quota, 403 permissions, 404 model).
- TIMEOUT: the provider request exceeded the 60-second timeout or was aborted.
- TOKEN_BUDGET_EXHAUSTED: generation stopped at the configured 4096-token limit, including possible thinking tokens.
- CONTENT_BLOCKED: Google returned a safety or related block.
- EMPTY_SUMMARY: the response had no usable output text.
- INVALID_PROVIDER_RESPONSE: parsing the successful response failed.
- NETWORK_ERROR: request failed before a response.
- INVALID_MODEL_CONFIGURATION: check GEMINI_MODEL.

The client-facing contract remains unchanged; failure diagnostics are server-side. See https://ai.google.dev/gemini-api/docs/troubleshooting and https://ai.google.dev/gemini-api/docs/thinking.
