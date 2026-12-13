import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { openDatabase, today } from "./database.mjs";

const derive = promisify(scrypt);
const random = () => randomBytes(32).toString("hex");
const digest = (value) => createHash("sha256").update(value).digest("hex");
const production = process.env.NODE_ENV === "production";
const { run, one, all } = openDatabase(
  process.env.DB_FILE,
  !production && process.env.DEMO !== "0",
);
const profile = "id,name,role,location,bio,years,skills,portfolio";
const attempts = new Map();
function check(ok, message = "Invalid input", status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
function link(value) {
  check(
    !value || (URL.canParse(value) && /^https?:\/\//i.test(value)),
    "Use a full http or https link.",
  );
  return value;
}
async function body(req) {
  check(
    req.headers["content-type"]?.split(";")[0] === "application/json" &&
      req.headers["x-filmin"] === "1" &&
      (!req.headers.origin ||
        new URL(req.headers.origin).host === req.headers.host),
    "Invalid request",
    403,
  );
  let bytes = 0,
    chunks = [];
  for await (const chunk of req) {
    bytes += chunk.length;
    check(bytes <= 32768, "Request too large", 413);
    chunks.push(chunk);
  }
  try {
    const result = JSON.parse(Buffer.concat(chunks));
    if (result && typeof result === "object" && !Array.isArray(result))
      return result;
  } catch {}
  check(false, "Invalid request body");
}

async function api(req, res, url) {
  const method = req.method;
  const b = method === "GET" ? {} : await body(req);
  const path = url.pathname.slice(4);
  const route = method + " " + path.replace(/\/\d+(?=\/|$)/, "/:id");
  const id = Number(path.split("/")[2]);
  const key = digest(
    req.headers.cookie?.match(/(?:^|; *)filmin=([a-f0-9]{64})(?:;|$)/)?.[1] ||
      "",
  );
  const uid = one(
    "SELECT user FROM sessions WHERE key=? AND expires>?",
    key,
    Date.now(),
  )?.user;
  const field = (name, max = 100, min = 1) => {
    const value = typeof b[name] === "string" ? b[name].trim() : "";
    check(
      value.length >= min && value.length <= max,
      "Check " + name + " (" + min + "–" + max + " characters).",
    );
    return value;
  };
  function cookie(token, age) {
    res.setHeader(
      "Set-Cookie",
      "filmin=" +
        token +
        "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
        age +
        (production ? "; Secure" : ""),
    );
  }
  if (route === "POST /auth/register" || route === "POST /auth/login") {
    const register = path.endsWith("register");
    const email = field("email", 254).toLowerCase();
    check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "Enter a valid email.");
    check(
      typeof b.password === "string" &&
        b.password.length >= 8 &&
        b.password.length <= 256,
      "Use 8 to 256 characters for your password.",
    );
    const now = Date.now();
    for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
    const bucket = register ? req.socket.remoteAddress : email;
    const counter = attempts.get(bucket) || { count: 0, until: now + 600000 };
    attempts.set(bucket, counter);
    check(
      ++counter.count <= 20,
      "Too many attempts. Try again in ten minutes.",
      429,
    );
    const user = one("SELECT id,hash FROM users WHERE email=?", email);
    const salt = register ? random() : user?.hash?.split(":")[0] || random();
    const hash = await derive(b.password, salt, 64, {
      N: 32768,
      maxmem: 64 * 1024 * 1024,
    });
    let userId;
    if (register) {
      const result = run(
        "INSERT OR IGNORE INTO users(email,hash,name,role) VALUES(?,?,?,?)",
        email,
        salt + ":" + hash.toString("hex"),
        field("name"),
        field("role"),
      );
      check(result.changes, "Email already registered.", 409);
      userId = result.lastInsertRowid;
      res.statusCode = 201;
    } else {
      check(
        user?.hash &&
          timingSafeEqual(hash, Buffer.from(user.hash.split(":")[1], "hex")),
        "Incorrect email or password.",
        401,
      );
      userId = user.id;
    }
    attempts.delete(bucket);
    const token = random();
    run("DELETE FROM sessions WHERE key=? OR expires<=?", key, now);
    run(
      "INSERT INTO sessions VALUES(?,?,?)",
      digest(token),
      userId,
      now + 604800000,
    );
    cookie(token, 604800);
    return one("SELECT " + profile + " FROM users WHERE id=?", userId);
  }
  if (route === "POST /auth/logout") {
    run("DELETE FROM sessions WHERE key=?", key);
    cookie("", 0);
    res.statusCode = 204;
    return;
  }
  if (route === "GET /profiles/:id") {
    const result = one("SELECT " + profile + " FROM users WHERE id=?", id);
    check(result, "Profile unavailable", 404);
    return result;
  }
  const select = `SELECT j.*,u.name,u.hash IS NULL AS sample,
    EXISTS(SELECT 1 FROM saves WHERE job=j.id AND user=?) AS saved,
    (SELECT status FROM applications WHERE job=j.id AND applicant=?) AS decision
    FROM jobs j JOIN users u ON j.owner=u.id`;
  const mine = uid || 0;
  if (route === "GET /opportunities") {
    const params = url.searchParams;
    const conditions = ["j.status='OPEN'", "deadline>=?"];
    const values = [today()];
    for (const [k, col] of Object.entries({
      role: "j.role",
      keyword: "j.title||' '||j.role||' '||j.description",
      location: "j.location",
      type: "j.type",
    })) {
      const value = params.get(k)?.trim();
      if (value) {
        conditions.push(
          k === "type" ? "j.type=?" : "instr(lower(" + col + "),lower(?))>0",
        );
        values.push(value);
      }
    }
    const where = " WHERE " + conditions.join(" AND ");
    const page = Math.max(0, parseInt(params.get("page")) || 0);
    const size = Math.min(48, Math.max(1, parseInt(params.get("size")) || 9));
    check(Number.isSafeInteger(page * size));
    const order =
      params.get("sort") === "deadline" ? "deadline,j.id DESC" : "j.id DESC";
    return {
      page,
      size,
      total: one("SELECT count(*) n FROM jobs j" + where, ...values).n,
      items: all(
        select + where + " ORDER BY " + order + " LIMIT ? OFFSET ?",
        mine,
        mine,
        ...values,
        size,
        page * size,
      ),
    };
  }
  const job = () => {
    const result = one(select + " WHERE j.id=?", mine, mine, id);
    check(result, "Opportunity unavailable", 404);
    return result;
  };
  if (route === "GET /opportunities/:id") return job();
  check(uid, "Please sign in again.", 401);
  const own = (j) =>
    check(j.owner === uid, "Only the creator can do that.", 403);
  switch (route) {
    case "PUT /profiles/me":
      check(
        Number.isInteger(b.years) && b.years >= 0 && b.years <= 100,
        "Check your experience.",
      );
      run(
        "UPDATE users SET name=?,role=?,location=?,bio=?,skills=?,years=?,portfolio=? WHERE id=?",
        field("name"),
        field("role"),
        field("location", 100, 0),
        field("bio", 1500, 0),
        field("skills", 300, 0),
        b.years,
        field("portfolio", 2000, 0).split(/\s+/).map(link).join("\n"),
        uid,
      );
    // Return the same public fields as the session endpoint.
    case "GET /profiles/me":
    case "GET /auth/me":
      return one("SELECT " + profile + " FROM users WHERE id=?", uid);
    case "GET /saved":
      return all(
        select +
          " WHERE j.id IN (SELECT job FROM saves WHERE user=?) ORDER BY j.id DESC",
        uid,
        uid,
        uid,
      );
    case "PUT /saved/:id":
      job();
      check(typeof b.saved === "boolean");
      run(
        b.saved
          ? "INSERT OR IGNORE INTO saves VALUES(?,?)"
          : "DELETE FROM saves WHERE user=? AND job=?",
        uid,
        id,
      );
      return job();
    case "GET /opportunities/mine":
      return all(
        "SELECT j.*,(SELECT COUNT(*) FROM applications WHERE job=j.id) AS applicants FROM jobs j WHERE owner=? ORDER BY id DESC",
        uid,
      );
    case "PUT /opportunities/:id":
    case "POST /opportunities": {
      if (method === "PUT") own(job());
      const date = field("deadline");
      check(
        /^\d{4}-\d\d-\d\d$/.test(date) &&
          date >= today() &&
          Number.isFinite(Date.parse(date)) &&
          new Date(date).toISOString().startsWith(date),
        "Choose today or a later date.",
      );
      check(Number.isInteger(b.image) && b.image >= 0 && b.image <= 5);
      check(
        [
          "Feature Film",
          "Short Film",
          "Web Series",
          "Documentary",
          "Commercial",
          "Music Video",
          "Other",
        ].includes(b.type),
      );
      const fields = [
        field("title"),
        field("role"),
        field("location"),
        field("description", 4000),
        date,
        b.image,
        field("pay"),
        b.type,
      ];
      if (method === "PUT") {
        run(
          "UPDATE jobs SET title=?,role=?,location=?,description=?,deadline=?,image=?,pay=?,type=? WHERE id=?",
          ...fields,
          id,
        );
        return job();
      }
      res.statusCode = 201;
      return {
        id: run(
          "INSERT INTO jobs(title,role,location,description,deadline,image,pay,type,owner) VALUES(?,?,?,?,?,?,?,?,?)",
          ...fields,
          uid,
        ).lastInsertRowid,
      };
    }
    case "PATCH /opportunities/:id/status":
      own(job());
      check(["OPEN", "CLOSED"].includes(b.status));
      run("UPDATE jobs SET status=? WHERE id=?", b.status, id);
      return job();
    case "POST /opportunities/:id/applications": {
      const j = job();
      check(j.owner !== uid, "You created this opportunity.");
      check(
        j.status === "OPEN" && j.deadline >= today(),
        "Applications are closed.",
      );
      const result = run(
        "INSERT OR IGNORE INTO applications(job,applicant,message,reel) VALUES(?,?,?,?)",
        id,
        uid,
        field("message", 2000),
        link(field("reel", 500, 0)),
      );
      check(result.changes, "Already applied.", 409);
      res.statusCode = 201;
      return { id: result.lastInsertRowid };
    }
    case "GET /applications/mine":
      return all(
        "SELECT j.*,a.message,a.reel,a.status decision,a.submitted FROM applications a JOIN jobs j ON j.id=a.job WHERE applicant=? ORDER BY a.id DESC",
        uid,
      );
    case "GET /opportunities/:id/applications":
      own(job());
      return all(
        `SELECT a.*,u.name,u.role,u.skills,u.years,u.location,u.portfolio,u.bio,u.email
        FROM applications a JOIN users u ON a.applicant=u.id WHERE job=? ORDER BY a.id DESC`,
        id,
      );
    case "PATCH /applications/:id/status": {
      const a = one(
        "SELECT j.owner,a.status FROM applications a JOIN jobs j ON a.job=j.id WHERE a.id=?",
        id,
      );
      check(a, "Application unavailable", 404);
      own(a);
      check(
        (a.status === "SUBMITTED" && b.status === "SHORTLISTED") ||
          (a.status === "SHORTLISTED" &&
            ["ACCEPTED", "REJECTED"].includes(b.status)),
        "Invalid status transition.",
        409,
      );
      check(
        run(
          "UPDATE applications SET status=? WHERE id=? AND status=?",
          b.status,
          id,
          a.status,
        ).changes,
        "Refresh to see the new status.",
        409,
      );
      return { status: b.status };
    }
    default:
      check(false, "Unknown route", 404);
  }
}
const types = {
  html: "text/html",
  js: "text/javascript",
  css: "text/css",
  webp: "image/webp",
  woff2: "font/woff2",
  svg: "image/svg+xml",
};
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  );
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname.startsWith("/api/")) {
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify(await api(req, res, url)));
    }
    const file = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    check(
      /^(jakarta\.woff2|icons\.svg|index\.html|app\.js|style\.css|([0-5]|set)\.webp)$/.test(
        file,
      ),
      "Not found",
      404,
    );
    res.setHeader("Content-Type", types[file.split(".")[1]]);
    res.end(await readFile(new URL("public/" + file, import.meta.url)));
  } catch (error) {
    if (!error.status) console.error(error);
    res.writeHead(error.status || 500, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        error: error.status ? error.message : "Unexpected server error",
      }),
    );
  }
}).listen(Number(process.env.PORT ?? 8080), function () {
  console.log("Filmin listening on " + this.address().port);
});
