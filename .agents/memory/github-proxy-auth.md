---
name: GitHub proxy authorization
description: Why GitHub pushes can fail despite a saved personal access token.
---

Git operations routed through `github.replit.internal` require a managed GitHub connection available to this environment. A stored personal access token does not by itself authorize that proxy.

**Why:** the proxy explicitly rejected a push with “No accessible GitHub connection was found”; Replit's secure Git-provider proxy documentation confirms that repository operations use connected-account authorization.

**How to apply:** use the integrations flow to connect GitHub and ensure repository access is authorized. Do not infer access from secret existence, repeatedly retry the same credentials, or bypass the secure proxy.
