import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { initial, view, check, fields, change } from "./model.mjs";

const hash = (token) => createHash("sha256").update(token).digest("hex");
const random = () => randomBytes(32).toString("hex");
const derive = promisify(scrypt);
const lifetime = 12 * 3600;

// Retry the entire operation on a stale read, including ownership and uniqueness checks.
async function update(store, key, fn) {
  for (let i = 0; i < 7; i++) {
    const old = await store.getWithMetadata(key, { type: "json" });
    const { data, result, write = true } = await fn(old?.data);
    if (!write) return result;
    const condition = old ? { onlyIfMatch: old.etag } : { onlyIfNew: true };
    const saved = await store.setJSON(key, data, condition);
    if (saved.modified) return result;
    await new Promise((r) => setTimeout(r, 15 * (i + 1) + Math.random() * 30));
  }
  check(false, "The network is busy. Please retry.", 503);
}

async function auth(d, action, b, key) {
  d.sessions = d.sessions.filter((s) => s.key !== key);
  if (action === "auth/logout") return { uid: 0, cookie: "" };
  const { text } = fields(b);
  const email = text("email", 254).toLowerCase();
  check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "Enter a valid email.");
  const pass = b.password;
  check(
    typeof pass === "string" &&
      pass.trim() &&
      pass.length >= 8 &&
      Buffer.byteLength(pass) <= 72,
    "Use a password of 8 to 72 bytes.",
  );
  const existing = d.accounts.find((a) => a.email === email);
  const salt = existing?.salt || random();
  const digest = await derive(pass, salt, 64, {
    N: 32768,
    maxmem: 64 * 1024 * 1024,
  });
  let uid;
  if (action === "auth/register") {
    check(!existing, "Email already registered.", 409);
    uid = d.next++;
    d.people.unshift({
      id: uid,
      name: text("name", 90),
      role: text("role"),
      sample: false,
      photo: -1,
      available: false,
      city: "",
      bio: "",
      skills: "",
      education: "",
      experience: "",
      portfolio: "",
    });
    d.accounts.push({ uid, email, salt, digest: digest.toString("hex") });
  } else {
    check(
      existing && timingSafeEqual(digest, Buffer.from(existing.digest, "hex")),
      "Check your email and password.",
      401,
    );
    uid = existing.uid;
  }
  const cookie = random();
  d.sessions.push({
    key: hash(cookie),
    uid,
    expires: Date.now() + lifetime * 1000,
  });
  return { uid, cookie };
}

export async function handle(request, store, ip) {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Netlify-CDN-Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  const reply = (value, status = 200) =>
    Response.json(value, { headers, status });
  try {
    const url = new URL(request.url);
    check(url.pathname.startsWith("/api/"), "Not found", 404);
    const action = url.pathname.slice(5);
    const read = request.method === "GET" && action === "state";
    const token = request.headers
      .get("cookie")
      ?.match(/(?:^|;\s*)filmin_session=([0-9a-f]{64})(?:;|$)/)?.[1];
    const key = hash(token || "");
    let b;
    const signing = ["auth/register", "auth/login", "auth/logout"].includes(
      action,
    );
    if (!read) {
      check(request.method === "POST", "Unsupported method.", 405);
      check(
        request.headers.get("X-Filmin") === "1" &&
          request.headers.get("content-type")?.split(";")[0] ===
            "application/json" &&
          (!request.headers.get("origin") ||
            request.headers.get("origin") === url.origin),
        "Reload the page and try again.",
        403,
      );
      const body = await request.text();
      check(body.length <= 32768, "Request too large", 413);
      try {
        b = JSON.parse(body);
      } catch {
        check(false);
      }
      check(b && typeof b === "object" && !Array.isArray(b));
      if (signing && action !== "auth/logout") {
        await update(store, "limits", (prior) => {
          const now = Date.now();
          const data = (prior || []).filter((x) => x.until > now);
          const id = hash(ip || "local");
          const current = data.find((x) => x.id === id);
          if (!current) data.push({ id, count: 1, until: now + 60000 });
          else
            check(
              ++current.count <= 15,
              "Please wait a minute before trying again.",
              429,
            );
          return { data };
        });
      }
    }
    const result = await update(store, "network-v1", async (prior) => {
      const d = prior || initial();
      d.sessions = d.sessions.filter((s) => s.expires > Date.now());
      const uid = d.sessions.find((s) => s.key === key)?.uid || 0;
      if (read) return { data: d, write: !prior, result: view(d, uid) };
      if (signing) return { data: d, result: await auth(d, action, b, key) };
      check(uid, "Please sign in.", 401);
      return { data: d, result: { id: change(d, action, uid, b) } };
    });
    if (signing && !read) {
      headers.set(
        "Set-Cookie",
        "filmin_session=" +
          result.cookie +
          "; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=" +
          (result.uid ? lifetime : 0),
      );
      return reply({ uid: result.uid });
    }
    return reply(result);
  } catch (e) {
    if (
      e.status &&
      e.status >= 400 &&
      e.status <= 599 &&
      e.constructor === Error
    )
      return reply({ error: e.message }, e.status);
    console.error("Storage request failed", e.name, e.status);
    return reply(
      { error: "Filmin could not reach storage. Please retry." },
      503,
    );
  }
}
