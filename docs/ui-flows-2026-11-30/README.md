# SmartOmni UI capture 30 November 2026

Open index.html for the searchable screenshot report. Each flow includes Function Description, Function Trigger, action-level Button/Navigation, Trigger, Function, official Business Rules and observed limitations.

Captured on 30 November 2026 at 1440 × 1000 desktop viewport. 28 principal flows; 70 fresh full-page screenshots (48 API-mode pages and 22 demo pages). FE source 388bc45; BE checkout ae83b09. Docker Compose was built and started locally; all 13 services were running, gateway/postgres/rabbitmq healthy, gateway /health HTTP 200. API FE: http://127.0.0.1:5174. Separate demo FE: http://127.0.0.1:5176.

API-mode means the FE instance was configured for the backend; it does not mean every component uses live data. AI analysis and sales calendar still use local demo logic in that instance. API screenshots use the existing local Owner. Customer, Manager and Super Admin screenshots use explicit frontend fixtures because no API credentials for those roles were available. Shopee downstream reads return HTTP 409 / REFRESH_FAILED; TikTok is not connected. No backend business data was changed: no real registration, invitation, import, stock edit, mapping, refund, checkout, payment, tenant lock or voucher issuance was submitted. Authentication and read-only availability checks were performed. No BE source/configuration/database was edited.

- FUNCTION_DESCRIPTIONS.md: editable text.
- screenshots/: original PNG captures.
- manifest.json: routes, headings, runtime failures and scoped checks.
- business-rules.json: concise user-supplied BR-001–060 baseline.
- flows.mjs: structured descriptions.
- capture.mjs and capture-details.mjs: repeatable browser capture scripts; require the two local FE instances and the existing ignored credentials file.
- build-report.mjs: validates image/source/BR references and rebuilds HTML and Markdown.

No product implementation changed. Never use the demo evidence as end-to-end acceptance of the supplied BR baseline.
