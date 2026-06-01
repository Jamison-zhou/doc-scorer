# Register Form Boundaries

## Goal

Reduce `app/(auth)/register/RegisterForm.tsx` by moving validation/data-shaping logic, the CTA button, and password-field UI into focused modules while preserving the existing registration flow.

## Tasks

1. Add register form model helpers.
   - Account email/phone validation regexes.
   - Zod schema and inferred form type.
   - Password-strength rules and colors.
   - Account normalization and API payload builder.

2. Add focused model tests.
   - Email accounts normalize to lowercase.
   - Phone accounts preserve digits.
   - Password-strength counting is stable.
   - Schema validates core fields and matching passwords.
   - API payload trims name and normalizes account.

3. Split UI boundaries.
   - Move submit CTA into `RegisterCta.tsx`.
   - Move password/confirm inputs, visibility buttons, strength bar, and hint bubble into `RegisterPasswordFields.tsx`.

4. Update `RegisterForm.tsx`.
   - Import schema/model helpers.
   - Replace inline payload construction with `buildRegisterPayload`.
   - Keep shell side effects, routing, and server-error mapping in the page-level form.

5. Verify.
   - Run targeted register-form model tests.
   - Run full tests.
   - Run production build.
   - Run whitespace diff check.
