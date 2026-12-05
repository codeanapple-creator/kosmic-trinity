---
name: Form callback validation
description: Why a documented form callback may lack a generated Zod body validator.
---

Do not assume every documented callback body gets a runtime Zod validator.

**Why:** this workspace's generator produced a TypeScript interface for a form-only callback but omitted its Zod body validator. Declaring both JSON and form content generated the validator; the server already accepted both formats.

**How to apply:** verify generated exports before importing callback validators. Declare both media types only when the route genuinely accepts both; otherwise provide explicit form validation rather than relying on a nonexistent generated schema.
