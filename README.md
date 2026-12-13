# Filmin

A professional network and casting board for film crews. React uses a same-origin API on both deployment targets.

## Netlify production

[Open Filmin](https://filmedin.netlify.app). Netlify builds the frontend and routes /api/* to frontend/netlify/functions/filmin.mjs. The function uses a persistent, site-scoped Netlify Blobs store with strong reads, conditional writes, scrypt password hashes and expiring HTTP-only cookies. Production uses filmin-live. Preview deployments have isolated stores. No external credentials or Java process are required on Netlify.

The first request seeds clearly marked fictional accounts and example roles. Real accounts and activity are saved across deployments. The Netlify store and Java database are independent. An account created in one is not present in the other.

Use Node 24 and run the following from the repository root to exercise the Netlify backend against the SDK's local emulator.

```sh
cd frontend
npm ci
npm run build
node test-netlify.mjs
```

This storage design is for small communities. It uses one versioned record for transactional changes and returns a filtered view per session. Move to a transactional database and paginated queries before scaling to a large network.

## Spring Boot alternative

Install JDK 21, Maven 3.9 and Node 22.12+ or 24. From the repository root run

```sh
npm run build
npm start
```

Open http://localhost:8080 in a browser. After building, the only runtime dependency is Java 21.

```sh
java -jar backend/target/filmin-3.0.0.jar
```

For React development, start the Java application, then run `npm --prefix frontend run dev`. Vite forwards the API to port 8080.

## Try the workflows

- Select Sign in, then Join Filmin. Use the account menu to edit profile details, skills, credits, education, portfolio and availability. Member profiles are public.
- Publish text or a photo using an HTTPS image URL. Members can comment, like, bookmark, repost and share links. Follow a member to filter the feed. Posts in groups and studio pages are public.
- Create a second account in a private window. Send a connection request, accept it in Network, then exchange messages. Messages refresh by polling. Open Alerts to see activity.
- Create groups and studio pages, or schedule events and collect RSVPs.
- Post a role, search or filter jobs, apply from another account with an optional reel, then shortlist and accept or reject from My listings. Application details and email are visible to the submitting member and listing owner. Deadlines follow India time.

The initial sample profiles are fictional. They can be followed but cannot sign in, accept requests, read applications or send messages. Use accounts you create to test two-way actions.

## Testing

Run `node --test integration.mjs` against a disposable running server on port 8080. The test creates three accounts and sample records. To start an isolated server for it, use

```sh
java -jar backend/target/filmin-3.0.0.jar '--spring.datasource.url=jdbc:h2:mem:test;DATABASE_TO_LOWER=TRUE' --filmin.demo=false
```

## Java deployment and limitations

The root Dockerfile builds the frontend and packages it into the Spring Boot JAR. Use a single Java container with a persistent writable volume mounted at /app/data and terminate HTTPS at the reverse proxy. Set SECURE_COOKIE=true for HTTPS. The default port is 8080 and can be set with PORT. Use FILMIN_DEMO=false before the first run for an empty database. The Dockerfile disables seeding by default.

H2 stores data in ./data relative to the working directory. Use the same working directory on restarts. Sessions expire on restart. This version starts a new database and does not import previous records. The older implementations remain in Git history. FILMIN_PRD.md describes the original MVP.


This implementation targets a small network. The state endpoint loads the visible dataset at once. Add server pagination, production monitoring, moderation, email verification and recovery before a large public rollout. Media and portfolios use external links. No media hosting, payments, ads or premium subscriptions are included.

## Design

White and mint surfaces, local Manrope and Plus Jakarta Sans fonts, Lucide icons, original generated imagery and reduced-motion support. Font and icon notices are in THIRD_PARTY.txt and the installed Manrope package.

[Phone layout](docs/390.jpg)


