# Login Form Model Boundary

## Goal

Move deterministic `LoginForm` rules into a pure model: account validation, account normalization, lockout/NextAuth error copy, and credentials sign-in payload construction.

## Success Criteria

- [x] Add failing pure unit tests for account validation, normalization, error mapping, and sign-in payload construction.
- [x] Extract a `loginFormModel.ts` beside `LoginForm.tsx`.
- [x] Keep shell animation state, focus styling, submit sequence, and rendered labels unchanged.
- [x] Run the targeted model test.
- [x] Run the full default test suite.
- [x] Run the production build.
- [x] Run whitespace diff check.
- [x] Update the refactor progress note.
