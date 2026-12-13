# JOHOKU Notion academic catalog (stage 2)

The existing six faculties retain names, colors and order. Introductions and courses are new proposals. No actual accreditation, degree, admissions, or course offering is asserted by the new catalog.

## Configuration (build environment, never PUBLIC_ or client-side)
- JOHOKU_ACADEMICS_SOURCE=notion (explicit cutover; omit for legacy)
- NOTION_API_KEY: read-only integration secret; share only faculty and curriculum DBs with this integration.
- NOTION_FACULTY_SOURCE_ID=43551522-3974-810f-a847-000b6ee7bd89
- NOTION_COURSE_SOURCE_ID=43551522-3974-810c-8f3e-000b1a3ecb52

Approve only reviewed rows via 公開承認. New records default false. Common courses can have no faculty. All referenced faculties must also be approved. Add course description and goal before approving. Build fails for invalid data, access errors or empty approved catalogs. New catalog is rendered as escaped text; no HTML from Notion is injected.

## Scope / verification
- /academics/ and /academics/syllabus/ switch with the flag; existing microCMS remains necessary for other pages and old URLs.
- Run `node --test tests/notion-academics.test.mjs`, existing fixture build and verify-build. Then build against real Notion using a preview deployment. Review all output for privacy and accreditation claims before production.
- Existing D1 / Access / library remain unchanged. Existing articles are not deleted.
- Rollback: unset JOHOKU_ACADEMICS_SOURCE and rebuild. If build fails, preserve previous successful deployment.
- Sitewide rename, removal of inaccurate accreditation/location metadata, and migration of non-academic content are separate work; do not deploy this as a completed rebrand.
