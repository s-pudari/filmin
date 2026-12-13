# Filmin

Find casting and crew roles across India, or post your own project and review submissions. One account can do both.

![Discover on desktop](docs/1360.jpg)

[Mobile preview](docs/390.jpg)

## Run locally

Use Node.js 24. From the repository root run `npm start` and open http://localhost:8080. The app uses Node's built-in SQLite and HTTP modules. There is no install or frontend build step.

The first local run creates six fictional roles in `data/filmin.sqlite`. Sample roles have no active owner. Use two new accounts to test hiring. To start empty, set `DEMO=0` before the first run with a fresh database. Existing records survive restarts. Set `DB_FILE` to change the path and `PORT` to change the listener.

1. Choose **Post a role**, create an account, then publish the project, role, compensation, location, deadline, description and cover.
2. Open a private window. Find the role, choose **Apply now**, and register. Add a note and optional showreel. Use the initials button to add a bio, skills, experience and portfolio links.
3. In the first window, use **My listings** to open the role. Review the applicant, shortlist them and record a final acceptance or rejection. Close the role to stop new submissions.
4. In the second window, open **My applications**. This page refreshes every 30 seconds while visible.

## Verification

Run `npm test` for the integration suite. It starts a separate process on a random port, uses a temporary SQLite file, checks ownership, sessions, input validation and concurrent submissions, then restarts the process against the same file.

For the browser test, use a disposable server and Python with Playwright installed. The test creates accounts and a listing.

```sh
DB_FILE=:memory: npm start
# In a second terminal
python -m pip install playwright
python -m playwright install chromium
python browser_test.py
```

Set `CHROME` to use a locally installed Chromium executable.

## Architecture and deployment

- `public/` contains the responsive client, local fonts, icons and generated artwork. See THIRD_PARTY.txt for licenses.
- `server.mjs` serves the client and same-origin JSON endpoints. Sessions use opaque HttpOnly cookies, hashed session tokens and a seven-day lifetime. Passwords use salted scrypt. Writes require JSON and a custom header. Profiles are public. Creators see applicant email and submissions only for their own projects.
- `database.mjs` sets up tables, foreign keys, indexes and an application uniqueness constraint. Deadlines run through the selected day in India.
- Build with `docker build -t filmin .` and run with `docker run -p 127.0.0.1:8080:8080 -v filmin-data:/app/data filmin`. For production, use a single instance with a persistent writable volume, backups and a TLS reverse proxy preserving the original Host header. Production cookies require HTTPS. Use a fresh production volume. Demo seeding is disabled in production.
- Before a public launch, configure proxy rate limits and backups and decide how to handle email verification, account recovery and abuse reports. Those workflows are outside this release.

## Compatibility

This is a standalone v2 implementation. It replaces the previous root scripts and starts with a separate database. It does not import earlier PostgreSQL, in-memory or browser records. The original React client, Java backend, Express companion, test_e2e.py and FILMIN_PRD.md remain as v1 references. The v2 server does not serve those directories. Run only the root application for v2.
