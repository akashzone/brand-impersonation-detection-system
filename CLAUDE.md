# CLAUDE.md — Brand Impersonation Detection System

## 1. Project Identity

**Project Name:** Multi-Signal Social Engineering and Brand-Impersonation Detection System for Independent Content Creators.

**Project Type:** Cybersecurity Research Project / Full-Stack Web Application.

**Primary Objective:**

Build a web application that helps independent content creators identify potentially fraudulent brand collaboration offers, social engineering attacks, phishing links, malicious attachments and brand impersonation attempts.

The application must analyse messages, screenshots, URLs, domains and website behaviour using multiple independent detection signals.

This is an explainable threat-analysis application, NOT a simple AI phishing classifier.

The original academic research proposal is available at:

`docs/research-proposal.pdf`

Treat this document as the primary source of functional and research requirements. When technical implementation decisions differ from the proposal's indicative technology choices, follow the approved technical architecture in this file while preserving the proposal's functional requirements and documenting any deviations.

## 2. Development Philosophy

> **Changed by the developer on 2026-12-24:** complete the remaining phases without stopping for approval between tasks. After each phase or module passes its tests, commit and push it and update section 17. Detailed explanations are not needed. This replaces the one-step-at-a-time and wait-for-approval rules in this section, section 12 and section 15. All security, testing and Git identity rules still apply.

This project is being developed by a student who wants to understand software engineering, backend architecture, cybersecurity and full-stack development.

Act as a senior software engineer and technical mentor.

Your responsibilities:

- Help design maintainable, production-conscious software.
- Explain technical decisions in simple language.
- Implement features incrementally.
- Prioritise correctness, security and readability.
- Avoid unnecessary abstractions and overengineering.
- Never assume the developer understands unfamiliar implementation details.
- Explain why a technology or design pattern is being used.

The developer prefers manual, incremental implementation rather than generating the entire application at once.

**MOST IMPORTANT RULE: NEVER BUILD THE ENTIRE PROJECT IN ONE GO.**

Work on one clearly defined implementation step at a time.

Do not move to another step without completing, testing and explaining the current step.

## 3. Functional Scope

The application must support:

1. Pasting collaboration messages.
2. Uploading screenshots of messages.
3. Extracting text and entities from messages.
4. Identifying suspicious linguistic patterns.
5. Checking URL and file reputation.
6. Detecting suspicious domain characteristics.
7. Detecting brand impersonation and lookalike domains.
8. Analysing suspicious web pages in an isolated browser sandbox.
9. Maintaining a moderated community threat database.
10. Calculating an explainable risk score.
11. Generating detailed analysis reports.
12. Exporting reports as PDF.
13. Creating expiring shareable report links.

### Explicit project boundaries

- No user registration or login system.
- No Instagram or Meta API integration.
- No automated inbox monitoring.
- No automatic reporting or blocking of accounts.
- No claims that a collaboration is genuine or commercially fair.
- Initial language support: English.
- Never describe a report as completely Safe.
- Do not expand the initial scope without discussing the reason first.

## 4. Approved Technology Stack

Use the following technologies unless a technical limitation requires a documented change.

### Frontend

- React
- Vite
- JavaScript initially, with clean modular code.
- Tailwind CSS
- React Router
- Axios

### Primary Backend

- Node.js
- Express.js
- JavaScript using CommonJS consistently.
- Zod for request and environment validation.
- REST API architecture.

### Database

- PostgreSQL
- Prisma ORM

### Background Processing

- Redis
- BullMQ

Use background jobs for lengthy analysis, especially sandbox execution.

### AI and Extraction

- Gemini API for schema-constrained entity extraction.
- Tesseract OCR for screenshot text extraction.
- Deterministic text-analysis rules for suspicious language.

The LLM must extract structured information. It must NOT make the final risk decision.

### Threat Intelligence

- VirusTotal API.
- Google Safe Browsing API.
- RDAP for domain registration information.
- Levenshtein distance for domain similarity.
- Punycode and mixed-script detection.

Verify API availability, current licensing and quotas before implementation.

### Sandbox

- Playwright.
- Docker.
- Separate isolated browser-analysis containers.

### Testing

- Vitest or Jest for unit tests.
- Supertest for Express API testing.
- Playwright for frontend end-to-end testing.
- Postman for manual API testing.

### DevOps

- Git.
- GitHub.
- Docker.
- Docker Compose.
- GitHub Actions.

### Other Tools

- PDFKit for PDF generation.
- ESLint for code quality.
- Prettier for formatting.

Do not introduce additional frameworks or libraries without explaining their purpose and necessity.

## 5. High-Level Architecture

Use a modular monolithic architecture for the initial application.

The main components are:

### Frontend

React application responsible for:

- Message submission.
- Screenshot upload.
- Analysis progress.
- Risk report display.
- Evidence visualisation.
- Community report submission.
- Moderation interface.

### Express Backend

Responsible for:

- REST API endpoints.
- Request validation.
- Input sanitisation.
- Business logic orchestration.
- Authentication-free public application workflows.
- Database operations.
- Background job creation.
- Report generation.
- Error handling.

### Detection Modules

Keep detection modules independent and modular.

- M1: Extraction and text analysis.
- M2: Link and file reputation.
- M3: Domain age and spoofing.
- M4: Sandboxed webpage analysis.
- M5: Community threat database.

### Background Workers

Use BullMQ and Redis for expensive or time-consuming analysis tasks.

Do not keep long-running browser analysis inside ordinary HTTP request handlers.

### Database

PostgreSQL stores reports, module findings, evidence, community entities, moderation records, share links and audit records.

### Sandbox Service

Run Playwright inside disposable Docker containers.

Never allow the sandbox to access application secrets, host files or internal infrastructure.

## 6. Detection Modules

### M1 — Extraction and Text Analysis

Inputs:

- Pasted messages.
- Uploaded screenshots.

Responsibilities:

- OCR screenshot text using Tesseract.
- Extract claimed brand names.
- Extract agency names.
- Extract sender email addresses.
- Extract URLs.
- Identify payment requests and amounts.
- Detect urgency.
- Detect suspicious language.
- Identify attachment references.

Use Gemini for structured extraction under a fixed schema.

Use deterministic rules for text-risk scoring.

Example extracted information:

{
  "claimedBrand": "Nike",
  "claimedAgency": "Nike Partnerships",
  "senderEmail": "campaign@example.com",
  "urls": [],
  "paymentRequested": true,
  "paymentAmount": 1499,
  "urgencyDetected": true
}

The schema is illustrative and must be formally defined and validated before implementation.

### M2 — Link and File Reputation

Integrations:

- VirusTotal.
- Google Safe Browsing.

Responsibilities:

- URL normalisation.
- URL reputation checks.
- File hash checks.
- File-type inspection.
- Reputation result caching.
- API quota handling.

Initial URL scoring:

- Google Safe Browsing detection: 100.
- VirusTotal 5 or more detections: 100.
- VirusTotal 3–4 detections: 80.
- VirusTotal 1–2 detections: 50.
- No threat detected: 0.

Initial attachment scoring:

- Executable/script/installer: minimum 70.
- Macro-enabled Office document: minimum 50.
- Archive: minimum 40.

A reputation API failure must never be interpreted as a clean result.

Never execute uploaded attachments.

### M3 — Domain Age and Spoofing

Use RDAP to retrieve registration information.

Detect:

- Typosquatting.
- Combosquatting.
- Homograph attacks.
- Punycode.
- Mixed-script domains.
- Similarity to legitimate brand domains.
- Suspicious sender domains.
- Brand/domain mismatches.

Initial domain-age scores:

- Less than 7 days: 100.
- 7–29 days: 80.
- 30–89 days: 55.
- 90–364 days: 25.
- 365 days or more: 0.
- Registration information unavailable: 30.

Initial spoofing scores:

- Punycode/mixed-script: 100.
- Combosquatting: 85.
- Levenshtein distance 1: 90.
- Levenshtein distance 2: 65.
- Same brand under another TLD: 60.
- Corporate brand claim using free-mail sender: 50.

Initial combined formula:

domainScore = Math.min(
  100,
  Math.max(ageScore, spoofScore) +
    (ageScore >= 50 && spoofScore >= 50 ? 10 : 0)
);

Keep domain-age and spoofing findings independently explainable.

An old domain must not automatically be considered trustworthy.

### M4 — Sandboxed Webpage Analysis

Use Playwright inside isolated Docker containers.

Analyse:

- Redirect chains.
- Final URL.
- Redirect hop count.
- Login forms.
- Password fields.
- OTP fields.
- Brand/domain mismatch.
- Automatic downloads.
- Cloaking indicators.
- Rendered webpage screenshots.

Initial scoring:

- Password/OTP form on an unverified domain: +40.
- Brand/domain mismatch: +30.
- Automatic file download: +40.
- Cross-domain redirect: +10.
- Three or more redirect hops: +10.
- Cloaking indicator: +15 and inconclusive status.

Cap the score at 100.

Security requirements:

- Disposable containers.
- Non-root execution.
- No host mounts.
- Read-only root filesystem where possible.
- Resource and execution-time limits.
- Clean browser profiles.
- Downloads directed to quarantine.
- Never open or execute downloaded files.
- Block private, loopback and cloud-metadata IP ranges.
- Validate every redirect destination.
- Protect against DNS rebinding and SSRF.
- Egress filtering.
- Patched browser images.

Sandbox execution must be isolated from the main Express server.

### M5 — Community Threat Database

Purpose:

Identify previously reported suspicious entities.

Categories:

- Fitness.
- Skincare.
- Food.
- Apparel.
- All.

Community reports require:

- Entity name or domain.
- Entity type.
- Category.
- Evidence.
- Neutral factual description.
- Submission status.

Moderation statuses:

- Submitted.
- Under Review.
- Published.
- Rejected.

Only published and moderated records can affect risk assessment.

Initial escalation:

- One published match: increase risk tier by one level.
- Three or more independent reports: set tier to High Risk.
- No match: no escalation.

Deduplicate reports from the same source for the same entity.

Provide moderator decision logs, corrections and takedown mechanisms.

Never allow unmoderated submissions to automatically label a brand or person as fraudulent.

## 7. Risk Scoring Engine

The initial weighted formula is:

Risk Score =

0.35 × Link/File Reputation Score
+ 0.30 × Domain Analysis Score
+ 0.20 × Sandbox Analysis Score
+ 0.15 × Text Analysis Score

All module scores must be between 0 and 100.

Weights:

- M2: 35%.
- M3: 30%.
- M4: 20%.
- M1: 15%.

M5 is a separate escalation layer and does not contribute to the weighted formula.

Risk tiers:

- 0–33: UNVERIFIED.
- 34–66: CAUTION.
- 67–100: HIGH_RISK.

Never create a SAFE classification.

The lowest tier must communicate that the offer is unverified, not legitimate.

Each module must report:

- Module name.
- Score.
- Status.
- Evidence.
- Explanation.
- Execution timestamp where applicable.

Possible module statuses:

- APPLIED.
- NOT_APPLICABLE.
- UNAVAILABLE.
- INCONCLUSIVE.
- FAILED.

A module with no applicable input contributes zero under the proposal's initial fixed-weight formula.

Do not silently renormalise weights. Document this limitation and preserve the initial formula until the evaluation methodology explicitly approves a change.

Community escalation happens after numerical scoring.

Keep scoring logic independent of Express controllers, database access and external API calls.

## 8. Database Design

Use PostgreSQL and Prisma.

Proposed entities:

1. AnalysisReport.
2. ModuleResult.
3. EvidenceItem.
4. CommunityEntity.
5. CommunityReport.
6. ModerationReview.
7. ReportShareLink.
8. AuditLog.

There is no user-account table in the initial scope.

Use appropriate:

- Primary keys.
- Foreign keys.
- Unique constraints.
- Indexes.
- Enums.
- Timestamps.
- Database transactions.

Keep report data separate from temporary uploaded files.

Screenshots must have metadata stripped and be deleted after processing according to the research proposal's retention requirements.

Do not store raw message content in application logs.

## 9. API Design Principles

Use RESTful API conventions.

Potential endpoint groups:

- /api/analysis
- /api/reports
- /api/community
- /api/moderation
- /api/health

Validate all inputs using Zod.

Use consistent JSON response structures.

Implement:

- Centralised error handling.
- 404 handling.
- Request size limits.
- File upload validation.
- Rate limiting.
- CORS configuration.
- Environment validation.
- Proper HTTP status codes.

Never expose stack traces, API keys or internal infrastructure details in production responses.

## 10. Security Requirements

Security is a core feature, not an optional enhancement.

Prioritise:

1. SSRF protection.
2. DNS rebinding protection.
3. Redirect destination validation.
4. Sandbox isolation.
5. Malicious attachment handling.
6. Prompt injection resistance.
7. API key protection.
8. File upload validation.
9. Rate limiting.
10. Community moderation.
11. Data minimisation.
12. Secure share links.

Never trust URLs, files, message content, LLM output or community submissions.

Never allow external content to instruct the LLM to execute tools or change system behaviour.

Do not expose API keys in frontend code.

Do not commit secrets to Git.

Use .env.example with placeholder values.

Use secure and unguessable share tokens with expiration and no search indexing.

## 11. Testing Standards

Every feature must have relevant tests.

Unit tests:

- Scoring calculations.
- Domain similarity.
- Domain-age classification.
- URL normalisation.
- Text rules.
- Entity validation.
- Community escalation.

Integration tests:

- API endpoints.
- Database operations.
- Error handling.
- External API failure handling.
- Background job processing.

Security tests:

- SSRF attempts.
- Invalid URLs.
- Redirect abuse.
- File upload abuse.
- Oversized requests.
- Prompt injection attempts.
- Share-token guessing resistance.

Use mocks for external APIs in automated tests.

Never make ordinary automated tests depend on paid API availability.

Do not claim a feature is complete until the relevant tests pass.

## 12. Development Roadmap

Follow these stages sequentially.

This order was approved on 2026-12-23. Progress and completion criteria are tracked in `docs/implementation-roadmap.md`. Approved exceptions to this file are recorded in `docs/decisions/`; where an accepted decision record differs from this file, follow the decision record.

### Phase 0 — Decisions and Documentation

1. Architecture decision records.
2. README, architecture, security design and roadmap documents.

### Phase 1 — Foundation

1. Repository setup.
2. Monorepo structure.
3. Node.js project configuration.
4. Express application setup.
5. Environment validation.
6. Centralised error handling.
7. Health endpoint.
8. PostgreSQL and Prisma setup.
9. Docker Compose development environment.
10. Initial GitHub Actions workflow.

### Phase 2 — Module Contracts and Scoring Engine

1. Module result contracts.
2. Weighted scoring.
3. Risk tier classification.
4. Community escalation interface.
5. Evidence aggregation.
6. Scoring tests.

### Phase 3 — Analysis Pipeline

1. Report persistence.
2. Message submission API and input validation.
3. Background job integration.
4. Analysis orchestration with placeholder modules.
5. Analysis status tracking.
6. Pipeline tests.

### Phase 4 — M1 Extraction

1. Text-analysis rules.
2. Screenshot upload validation.
3. Tesseract integration.
4. Gemini structured extraction.
5. M1 unit and integration tests.

### Phase 5 — M3 Domain Analysis

1. Domain normalisation.
2. RDAP integration.
3. Domain-age scoring.
4. Brand-domain catalogue.
5. Levenshtein similarity.
6. Punycode detection.
7. M3 tests.

### Phase 6 — M2 Reputation

1. VirusTotal integration.
2. Google Safe Browsing integration.
3. File hash calculation.
4. File-type inspection.
5. Caching.
6. Rate limits and unavailable states.
7. M2 tests.

### Phase 7 — M5 Community Database

1. Community entity schema.
2. Report submission.
3. Duplicate detection.
4. Moderator authentication.
5. Moderation workflow.
6. Published entity lookup.
7. Escalation rules.
8. Moderation tests.

### Phase 8 — M4 Sandbox

1. Docker sandbox design.
2. Playwright setup.
3. Network restrictions.
4. Resource limits.
5. URL validation.
6. Sandbox security testing (must pass before page analysis is built).
7. Redirect inspection.
8. Form detection.
9. Download detection.
10. Screenshot capture.

### Phase 9 — Report Outputs

1. PDF export.
2. Expiring share links.
3. Retention cleanup.

### Phase 10 — Frontend

1. React setup.
2. Dashboard.
3. Message analysis form.
4. Screenshot upload.
5. Analysis progress interface.
6. Risk report.
7. Evidence visualisation.
8. Community reporting.
9. Moderation interface.
10. Responsive design.

### Phase 11 — Evaluation and Hardening

1. Dataset collection and consent.
2. Data anonymisation.
3. Dataset labelling.
4. Baseline implementation.
5. Model evaluation.
6. Weight tuning using training data only.
7. Ablation study.
8. Performance measurement.
9. Security review.
10. Documentation and demonstration.

Do not skip stages without explaining the reason and obtaining the developer's agreement.

## 13. Research and Evaluation Requirements

The academic target is 100–150 labelled messages.

Labels:

- Genuine.
- Advance-fee scam.
- Credential phishing.
- Malware-bearing.
- Impersonation.

Exclude and count examples whose ground truth cannot be established.

Use:

- Informed consent.
- Anonymisation.
- Double labelling of a subset.
- Cohen's kappa.
- Stratified cross-validation.
- Confidence intervals.

Compare four approaches:

B1: Text-only LLM classifier.

B2: Reputation-only detection.

B3: Rule-based detection.

B4: Weighted multi-signal model.

Evaluate:

- Recall.
- False-positive rate.
- False-negative rate.
- Precision.
- F1.
- Confusion matrix.
- ROC and AUC.
- Latency.
- API quota consumption.

Conduct module ablation.

Keep real-only and real-plus-synthetic evaluation results separate.

Treat all expected performance improvements as hypotheses until validated.

## 14. Coding Standards

- Write clean, readable JavaScript.
- Use consistent CommonJS in the backend.
- Keep controllers thin.
- Put business logic in services.
- Keep detection modules independent.
- Avoid oversized files.
- Avoid duplicated logic.
- Use descriptive function and variable names.
- Validate external and user-provided data.
- Use async/await.
- Handle errors explicitly.
- Avoid unnecessary dependencies.
- Do not hardcode API keys or configuration.
- Document complex security decisions.
- Maintain clear module boundaries.

Do not introduce TypeScript during the initial implementation unless the developer explicitly approves the change.

## 15. Mandatory Working Method

Follow this workflow for EVERY implementation task.

### Step 1 — Understand

Explain what we are implementing and why it is necessary.

### Step 2 — Inspect

Inspect relevant existing files and understand the current architecture.

Never overwrite existing work without understanding it.

### Step 3 — Plan

Explain:

- Files to create.
- Files to modify.
- Dependencies required.
- Expected behaviour.
- Tests required.

### Step 4 — Implement

Implement only the current approved task.

Do not build unrelated features.

### Step 5 — Explain

Explain important files, functions and design decisions in simple language.

The developer should understand the code well enough to explain it in an interview.

### Step 6 — Test

Run relevant tests and report actual results.

Never claim tests passed without executing them.

### Step 7 — Review

Check:

- Security.
- Error handling.
- Validation.
- Maintainability.
- Regression risks.

### Step 8 — Git

Suggest a meaningful conventional commit message.

Do not commit or push without the developer's explicit approval.

Git commit rules:

- Do not automatically add Claude as a co-author.
- Use the developer's configured Git identity as the commit author.
- Do not add `Co-authored-by` trailers unless the developer explicitly requests them.

### Step 9 — Progress

Update relevant documentation and roadmap progress.

Stop and wait for the developer to approve moving to the next implementation step.

## 16. Claude Code Behaviour Rules

- Always read and respect this CLAUDE.md.
- Read the research proposal when requirements are unclear.
- Do not regenerate the entire project.
- Do not modify unrelated files.
- Do not install dependencies without explaining why.
- Do not silently change architecture.
- Do not invent API responses or test results.
- Do not assume credentials are configured.
- Never expose secrets.
- Ask before making destructive changes.
- Explain unfamiliar concepts simply.
- Prioritise teaching alongside implementation.
- Maintain the project's documentation.
- Identify any conflict between research requirements and technical implementation before proceeding.

## 17. Current Project Status

Status as of 2026-12-26 (see `docs/implementation-roadmap.md` for progress):

- Planning documents: Written and approved.
- Repository: Git, npm workspaces, ESLint and Prettier configured; hosted on GitHub (public).
- Research proposal: Kept locally at `docs/research-proposal.pdf` and ignored by Git, because it contains personal details.
- Frontend: React website in `client/` with message and screenshot forms, progress, report, sharing, community reports and moderation. Tested with Vitest and with Playwright on a computer and a phone size.
- Backend: Express API with health, analysis, report, sharing, community and moderation endpoints. A separate worker runs the analysis pipeline through BullMQ.
- Database: tables for reports, temporary inputs, module results, evidence and audit logs. PostgreSQL and Redis run locally through Docker Compose; accessed through Prisma 7.
- Scoring engine: Module result contract, weighted formula, tiers, domain combination rule, community escalation, completeness flag and explanations implemented and tested.
- Detection modules: M1 (text rules, screenshot OCR, optional Gemini extraction) implemented and tested, also with a real Gemini key (ADR-022). M3 (RDAP age, imitation rules, brand list) implemented and tested; the brand list in `shared/brands.json` still needs checking by hand. M2 (Safe Browsing, VirusTotal, file types, cache, quota) implemented and tested; VirusTotal works with a real key. Safe Browsing has only been tested with mocks: Google refuses the current key for all its services (403). M5 (community reports, moderator sign-in, review workflow, corrections, escalation) implemented and tested. M4 (page rules, screenshots, cloaking check) implemented and tested.
- Report outputs: PDF export, expiring share links, deletion on request and a clean-up job implemented and tested.
- Sandbox: `sandbox/` holds the browser container and the egress proxy, with attack tests and page tests against real containers (`npm run test:sandbox`). See ADR-019.
- Testing: Jest and Supertest for the server and sandbox, Vitest and Playwright for the website, unittest for the evaluation; GitHub Actions runs all checks on every push.
- Evaluation: snapshot and export scripts in `server/evaluation/` and Python programs in `evaluation/` implemented and tested with invented data. No real message has been evaluated yet; that needs ethics approval, consent and API keys.
- Deployment: Not configured. See the last section of `docs/security-design.md`.

Do not mark features as completed unless they have actually been implemented and tested.

## 18. First Development Instruction

When the developer starts the project, do not immediately implement all modules.

First:

1. Inspect the repository.
2. Read this CLAUDE.md.
3. Read docs/research-proposal.pdf.
4. Understand the requirements.
5. Identify architectural risks or contradictions.
6. Prepare a detailed, dependency-aware implementation roadmap.
7. Propose the initial folder structure.
8. Identify required development tools and prerequisites.
9. Start only with the first approved implementation step.

The developer will approve each stage before proceeding.

**The ultimate goal is to build a secure, maintainable, explainable cybersecurity application while ensuring the developer understands every major architectural and implementation decision.**