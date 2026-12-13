import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";

export const today = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 10);

export function openDatabase(file, demo) {
  if (!file) mkdirSync("data", { recursive: true });
  const db = new DatabaseSync(file || "data/filmin.sqlite");
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, hash TEXT,
      name TEXT NOT NULL, role TEXT NOT NULL, location TEXT DEFAULT '',
      bio TEXT DEFAULT '', skills TEXT DEFAULT '', years INTEGER DEFAULT 0,
      portfolio TEXT DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS sessions(
      key TEXT PRIMARY KEY, user INTEGER REFERENCES users, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS jobs(
      id INTEGER PRIMARY KEY, owner INTEGER NOT NULL REFERENCES users,
      title TEXT NOT NULL, role TEXT NOT NULL, type TEXT NOT NULL,
      location TEXT NOT NULL, description TEXT NOT NULL, deadline TEXT NOT NULL,
      pay TEXT NOT NULL, image INTEGER NOT NULL, status TEXT DEFAULT 'OPEN',
      created TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS applications(
      id INTEGER PRIMARY KEY, job INTEGER NOT NULL REFERENCES jobs,
      applicant INTEGER NOT NULL REFERENCES users, message TEXT NOT NULL, reel TEXT NOT NULL,
      status TEXT DEFAULT 'SUBMITTED', submitted TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(job,applicant)
    );
    CREATE TABLE IF NOT EXISTS saves(
      user INTEGER REFERENCES users, job INTEGER REFERENCES jobs, PRIMARY KEY(user,job)
    );
    CREATE INDEX IF NOT EXISTS by_applicant ON applications(applicant);
    CREATE INDEX IF NOT EXISTS by_owner ON jobs(owner);
  `);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  if (demo && !one("SELECT id FROM users")) {
    db.exec("BEGIN");
    run(
      "INSERT INTO users(email,name,role) VALUES('studio@example.invalid','Filmin Studio','Sample projects')",
    );
    const rows = [
      [
        "After the Rain",
        "Lead Actress",
        "Feature Film",
        "Hyderabad",
        "₹8,000 / day",
        "A Telugu family drama about a daughter returning to her village. Send a short monologue in Telugu and your availability for a three-week shoot.",
      ],
      [
        "Midnight Metro",
        "Film Editor",
        "Web Series",
        "Mumbai",
        "₹65,000 / month",
        "Shape six episodes of a neo-noir thriller. Share a narrative cut and describe your approach to building suspense.",
      ],
      [
        "Beyond the Hills",
        "Cinematographer",
        "Documentary",
        "Manali",
        "₹12,000 / day",
        "Join a small documentary unit filming mountain communities. Include examples of natural light and handheld work.",
      ],
      [
        "Low Tide",
        "Sound Designer",
        "Short Film",
        "Chennai",
        "₹25,000 flat",
        "Create an immersive coastal soundscape for a Tamil short. Please include a link to a recent mix.",
      ],
      [
        "Rhythm",
        "Contemporary Dancer",
        "Music Video",
        "Bengaluru",
        "₹6,000 / day",
        "Perform in a studio music video with a small ensemble. Share a full-body dance reel.",
      ],
      [
        "The Long Way Home",
        "Supporting Actor",
        "Commercial",
        "Kochi",
        "₹9,000 / day",
        "Play one of two friends on a road trip in Kerala. Send a Malayalam introduction and a comedy scene.",
      ],
    ];
    rows
      .map((row, i) => [...row, i])
      .reverse()
      .forEach(([title, role, type, city, pay, desc, i]) => {
        const deadline = new Date(Date.now() + (14 + i * 3) * 86400000)
          .toISOString()
          .slice(0, 10);
        run(
          "INSERT INTO jobs(owner,title,role,type,location,pay,description,image,deadline) VALUES(1,?,?,?,?,?,?,?,?)",
          title,
          role,
          type,
          city,
          pay,
          desc,
          i,
          deadline,
        );
      });
    db.exec("COMMIT");
  }
  return { db, run, one, all };
}
