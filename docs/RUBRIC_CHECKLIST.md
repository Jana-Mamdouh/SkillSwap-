# Rubric alignment — evidence and remaining requirements

This is an evidence checklist, not a prediction or guarantee of assigned marks.

| Criterion | Weight | Evidence | Status |
|---|---:|---|---|
| Two NestJS microservices per member and separate DBs | 25 | 12 independent NestJS projects, 12 distinct individual database names; actual MongoDB collection list | Locally verified |
| Real-time feature | 20 | Person 1 short polling, Person 2 long polling, Person 3 webhooks, Person 4 WebSockets, Person 5 SSE, Person 6 short polling; acceptance and browser logs | Locally verified features; six-person method reuse needs instructor approval |
| All four Next.js rendering methods per person | 15 | 24 required pages in App Router; CSR client components, dynamic SSR, force-static guides, ISR manifest | Production build verified |
| NestJS building blocks | 15 | Controllers, modules, services, DTOs, guards, pipes, interceptors; filenames in individual docs | Verified in code and builds |
| Integration and own documentation | 10 | Six integrations; individual docs, API example appendix, local screenshots and real acceptance scenario | Local evidence available; append online evidence and student identity |
| Online deployment | 15 | render.yaml, deployment guide and URL verification script | **Pending actual public deployment** |

## Required page mapping

| Person | CSR | SSR | SSG | ISR |
|---|---|---|---|---|
| 1 | /manage-my-skills | /skills/[id] | /skill-categories-guide | /explore-skills |
| 2 | /exchange-requests | /my-matches | /how-matching-works | /recommended-skills |
| 3 | /book-session | /sessions/[id] | /booking-guide | /featured-sessions |
| 4 | /live-chat | /conversations | /communication-guidelines | /community-discussions |
| 5 | /learning-dashboard | /learning-goals/[id] | /learning-tips | /popular-goals |
| 6 | /submit-review | /reputation-profile | /reputation-guide | /top-mentors |

## Individual deliverables: six real integrations
1. Skills → Reviews (owner rating API); frontend renders it in SSR. Categories → Skills.
2. Matching/Requests → Skills.
3. Bookings → accepted Exchange Requests and Availability webhook.
4. Conversations → accepted Exchange Requests; Messages → Conversations.
5. Progress → Bookings (completed session sync) plus Goals.
6. Reviews → Bookings (participant and completion validation); Reputation → Reviews and Bookings.

Each student's own documentation lists the two databases, architectural relationships, API endpoints, real-time method and flow, pages and rendering rationale, files, integration, proposed deployment and local evidence. Public deployment evidence must be appended after hosting.

Shared tasks: authentication registration and JWT validation, gateway routing and auth/error handling, frontend initial setup/navigation/styling. Shared pieces do not count toward the 12 individual services.
