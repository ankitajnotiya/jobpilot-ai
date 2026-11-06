# Jobpilot PHP API

PHP 8.2+, MySQL, PDO, Composer, and Phinx migrations.

## Setup

1. Set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASS` as process environment variables. `.env.example` is a reference only; this setup does not load `.env` files.
2. Create the `jobpilot` database, or import `database.sql` once.
3. Run `composer install`.
4. Run `composer db:migrate` to create/update tables from migrations.
5. Run `composer serve` and open `http://127.0.0.1:8000/api/health`.

Use either the Phinx migrations or `database.sql` for the initial schema; do not import the SQL file after migrations have already created the tables.

## Job discovery

`POST /api/v1/jobs/discover` requires an authenticated Bearer token. It accepts a search query, provider keys, and board identifiers; each request is limited to three boards total and results are saved only to the authenticated user's feed.

```json
{
	"query": "PHP developer",
	"providers": ["greenhouse", "lever", "ashby"],
	"boards": {
		"greenhouse": ["company-board"],
		"lever": ["company-site"],
		"ashby": ["company-board"]
	}
}
```

Greenhouse, Lever, and Ashby use their public job-board JSON feeds. Adzuna can be selected with a two-letter country code and requires `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`; `ADZUNA_COUNTRY` defaults to `gb`. Feed requests use native PHP cURL with fixed HTTPS hosts, response-size limits, and timeouts. LinkedIn, Indeed, Naukri, and Glassdoor are not scraped or represented as connected providers.

When a user opens the Jobs Feed, it searches the Adzuna India feed once per IST day for Frontend Developer, Software Developer, Full Stack Developer, MERN Stack Developer, Python Developer, and Backend Developer. It requests up to 10 results per role. This is a page-open refresh, not a background scheduler; results depend on Adzuna availability and credentials configured in `backend/.env`, and a minimum number of new listings cannot be guaranteed. Naukri, Indeed, and Internshala listings can still be synced from their search pages through the browser extension.

`MAX_DAILY_APPLICATIONS` defaults to 80 and is clamped to a maximum of 80. Auto-apply separately caps each supported portal at 20 successful applications per IST day; once a portal reaches its cap, the extension moves to the next portal. The default counts only confirmed successful applications.