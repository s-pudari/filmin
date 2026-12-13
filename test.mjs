import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { today } from "./database.mjs";

test("casting workflow with a persistent database and isolated sessions", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "filmin-"));
  let server, url;
  async function start() {
    server = spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        PORT: 0,
        DB_FILE: join(dir, "test.sqlite"),
        DEMO: "0",
        NODE_ENV: "test",
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
    const [line] = await Promise.race([
      once(server.stdout, "data"),
      once(server, "exit").then(() => {
        throw Error("Startup failed");
      }),
    ]);
    url = "http://127.0.0.1:" + String(line).trim().split(" ").at(-1) + "/api/";
  }
  async function stop() {
    if (server.exitCode === null && !server.killed) {
      server.kill();
      await once(server, "exit");
    }
  }
  t.after(async () => {
    await stop();
    rmSync(dir, { recursive: true });
  });
  await start();
  async function request(
    cookie,
    path,
    status = 200,
    data,
    method = data ? "POST" : "GET",
  ) {
    const res = await fetch(url + path, {
      method,
      headers: { cookie, "X-Filmin": "1", "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const result = res.status === 204 ? {} : await res.json();
    assert.equal(res.status, status, path + JSON.stringify(result));
    assert(!("hash" in result));
    return res.headers.get("set-cookie")?.split(";")[0] || result;
  }
  const account = (name) => ({
    name,
    role: "Editor",
    email: name + "@example.org",
    password: "example-test-pass",
  });
  const owner = await request("", "auth/register", 201, account("director"));
  const talent = await request("", "auth/register", 201, account("artist"));
  await request("", "auth/login", 401, {
    ...account("artist"),
    password: "incorrect",
  });
  await request("", "auth/register", 409, account("artist"));
  await request("", "auth/me", 401);
  assert.equal(
    (
      await fetch(url + "auth/logout", {
        method: "POST",
        headers: { cookie: owner },
      })
    ).status,
    403,
  );
  const profile = {
    name: "Artist",
    role: "Editor",
    years: 2,
    portfolio: "https://example.org/work",
  };
  await request(
    talent,
    "profiles/me",
    400,
    { ...profile, portfolio: "invalid" },
    "PUT",
  );
  await request(talent, "profiles/me", 200, profile, "PUT");
  const publicProfile = await request("", "profiles/2");
  assert.equal(publicProfile.portfolio, profile.portfolio);
  assert(!("email" in publicProfile));
  const data = {
    title: "Test",
    role: "Editor",
    type: "Feature Film",
    location: "Chennai",
    description: "Drama",
    pay: "Paid",
    deadline: today(),
    image: 1,
  };
  await request(owner, "opportunities", 400, {
    ...data,
    deadline: "2000-01-01",
  });
  const { id } = await request(owner, "opportunities", 201, data);
  const job = "opportunities/" + id,
    list = job + "/applications";
  await request(talent, job, 403, data, "PUT");
  await request(owner, job, 200, { ...data, title: "Another film" }, "PUT");
  assert.equal(
    (
      await request(
        "",
        "opportunities?keyword=another&role=editor&location=chennai&type=Feature+Film",
      )
    ).total,
    1,
  );
  await request(talent, "saved/" + id, 200, { saved: true }, "PUT");
  await request(owner, list, 400, { message: "Own" });
  await request(owner, job + "/status", 200, { status: "CLOSED" }, "PATCH");
  await request(talent, list, 400, { message: "Late" });
  assert.equal((await request("", "opportunities")).total, 0);
  await request(owner, job + "/status", 200, { status: "OPEN" }, "PATCH");
  const apply = () =>
    fetch(url + list, {
      method: "POST",
      headers: {
        cookie: talent,
        "X-Filmin": "1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: "Please review",
        reel: "https://example.org",
      }),
    });
  assert.deepEqual(
    (await Promise.all([apply(), apply()])).map((r) => r.status).sort(),
    [201, 409],
  );
  await request(talent, list, 403);
  await request("", list, 401);
  const [a] = await request(owner, list);
  assert.equal(a.message, "Please review");
  const status = "applications/" + a.id + "/status";
  await request(talent, status, 403, { status: "SHORTLISTED" }, "PATCH");
  await request(owner, status, 409, { status: "ACCEPTED" }, "PATCH");
  await request(owner, status, 200, { status: "SHORTLISTED" }, "PATCH");
  await request(owner, status, 200, { status: "ACCEPTED" }, "PATCH");
  await request(owner, status, 409, { status: "REJECTED" }, "PATCH");
  await stop();
  await start();
  assert.equal(
    (await request(talent, "applications/mine"))[0].decision,
    "ACCEPTED",
  );
  assert.equal((await request(talent, "saved")).length, 1);
  assert.equal((await request(owner, "applications/mine")).length, 0);
  await request(talent, "auth/logout", 204, {});
  await request(talent, "auth/me", 401);
  await request("", "auth/login", 200, account("artist"));
});
