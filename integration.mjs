// Run against a disposable Spring Boot instance. No server runs in JavaScript.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

const origin = process.env.FILMIN_TEST_URL || "http://localhost:8080";
async function member(name) {
  let cookie = "";
  async function request(path, data, expected = 200) {
    const response = await fetch(origin + "/api/" + path, {
      method: data ? "POST" : "GET",
      headers: { cookie, "X-Filmin": "1", "Content-Type": "application/json" },
      body: data ? JSON.stringify(data) : undefined,
    });
    const result = await response.json();
    assert.equal(response.status, expected, path + " " + (result.error || ""));
    cookie = response.headers.get("set-cookie")?.split(";")[0] || cookie;
    return result;
  }
  const credentials = {
    name,
    role: "Actor",
    email: randomUUID() + "@example.org",
    password: randomUUID(),
  };
  const { uid } = await request("auth/register", credentials);
  return { request, uid, credentials, state: () => request("state") };
}

test("private network, feed and casting lifecycle", async () => {
  const director = await member("Director"),
    actor = await member("Lead"),
    other = await member("Observer");
  await director.request("invite", { id: actor.uid });
  await director.request("accept", { id: actor.uid }, 400);
  await actor.request("message", { id: director.uid, body: "too early" }, 400);
  await actor.request("accept", { id: director.uid });
  await actor.request("message", { id: director.uid, body: "private" });
  assert.equal((await director.state()).messages[0].body, "private");
  assert.equal((await other.state()).messages.length, 0);
  const post = await actor.request("post", { body: "First look" });
  await director.request("comment", { id: post.id, body: "Great shot" });
  await director.request("like", post);
  await other.request("deletePost", post, 403);
  const job = await director.request("job", {
    title: "Test",
    role: "Actor",
    pay: "Paid",
    city: "Pune",
    category: "Short Film",
    image: 1,
    deadline: "2099-01-01",
    body: "Drama",
  });
  const application = {
    id: job.id,
    body: "Reel enclosed",
    reel: "https://example.org",
  };
  await director.request("apply", application, 400);
  await actor.request("apply", application);
  await actor.request("apply", application, 409);
  await actor.request("saveJob", job);
  const record = (await director.state()).applications.find(
    (a) => a.jobid === job.id,
  );
  const stranger = await other.state();
  assert.equal(stranger.applications.length, 0);
  assert(!stranger.people.some((p) => "email" in p || "secret" in p));
  assert(!stranger.links.some((l) => l.kind === "saveJob"));
  const decide = (who, status, code) =>
    who.request("decision", { id: record.id, status }, code);
  await decide(other, "Shortlisted", 403);
  await decide(director, "Accepted", 400);
  await decide(director, "Shortlisted");
  await decide(director, "Accepted");
  assert.equal((await actor.state()).applications[0].status, "Accepted");
  await director.request("close", job);
  await other.request("apply", application, 400);
  await actor.request("auth/logout", {});
  await actor.request("post", { body: "private" }, 401);
  await actor.request("auth/login", actor.credentials);
  assert.equal((await actor.state()).uid, actor.uid);
});
