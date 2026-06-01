# LLM API Key Crypto Boundary

## Goal

Move API key AES-GCM encryption helpers out of `lib/platform/llm.ts` while keeping the existing `lib/platform/llm` public exports compatible.

## Tasks

1. Add `lib/platform/llm/apiKeyCrypto.ts`.
   - Move `encryptApiKey`.
   - Move `decryptApiKey`.

2. Add focused tests.
   - Verify round-trip encryption/decryption.
   - Verify different IVs for repeated encryption.
   - Verify wrong keys fail.
   - Verify invalid key length errors are preserved.

3. Update `lib/platform/llm.ts`.
   - Import `decryptApiKey` for the factory.
   - Re-export `encryptApiKey` and `decryptApiKey` for existing callers.
   - Remove direct crypto imports from `llm.ts`.

4. Verify.
   - Run targeted crypto and LLM tests.
   - Run the full test suite.
   - Run the production build.
