import seed from "../src/snapshot.json" with { type: "json" };

const day = (ms) => new Date(ms + 19800000).toISOString().slice(0, 10);
export function initial() {
  const now = Date.now();
  const db = structuredClone(seed);
  db.jobs.forEach((j, i) => {
    j.deadline = day(now + (12 + 2 * i) * 86400000);
  });
  db.posts.forEach((p, i) => {
    p.created = now - (i + 1) * 3600000;
  });
  return { ...db, next: 10, accounts: [], sessions: [] };
}
export function check(condition, message = "Invalid request", status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
export function view(d, u) {
  const owned = new Set(d.jobs.filter((j) => j.author === u).map((j) => j.id));
  return {
    uid: u,
    today: day(Date.now()),
    people: d.people,
    posts: d.posts,
    comments: d.comments,
    jobs: d.jobs,
    spaces: d.spaces,
    links: d.links.filter(
      (l) => l.author === u || !["bookmark", "saveJob"].includes(l.kind),
    ),
    connections: d.connections.filter((c) => c.lowid === u || c.highid === u),
    messages: d.messages.filter((m) => m.author === u || m.recipient === u),
    notifications: d.notifications
      .filter((n) => n.recipient === u)
      .slice(0, 100),
    applications: d.applications
      .filter((a) => a.author === u || owned.has(a.jobid))
      .map((a) => ({
        ...a,
        email: d.accounts.find((x) => x.uid === a.author)?.email,
      })),
  };
}
export function fields(b) {
  function text(k, max = 100, required = true) {
    const value = typeof b[k] === "string" ? b[k].trim() : "";
    check(
      (!required || value.length) && value.length <= max,
      "Check " + k + " (up to " + max + " characters).",
    );
    return value;
  }
  function url(k) {
    const v = text(k, 600, false);
    if (!v) return "";
    check(/^https:\/\//i.test(v) && URL.canParse(v), "Enter an HTTPS link.");
    const uri = new URL(v);
    check(!uri.username && !uri.password, "Remove credentials from the link.");
    return uri.href;
  }
  function date(k) {
    const value = text(k, 10);
    check(
      /^\d{4}-\d\d-\d\d$/.test(value) &&
        Number.isFinite(Date.parse(value)) &&
        day(Date.parse(value)) === value &&
        value >= day(Date.now()),
      "Choose today or later.",
    );
    return value;
  }
  return { text, url, date };
}

export function change(db, action, u, b) {
  const { text, url, date } = fields(b);
  const t = Number(b.id),
    now = Date.now();
  const own = (row) =>
    check(row.author === u, "Only the creator can do this.", 403);
  function find(collection, id = t) {
    const row = db[collection].find((x) => x.id === id);
    check(row, "This item is unavailable.", 404);
    return row;
  }
  function add(collection, values) {
    const row = { id: db.next++, author: u, created: now, ...values };
    if (["messages", "comments"].includes(collection)) db[collection].push(row);
    else db[collection].unshift(row);
    return row.id;
  }
  function notify(recipient, body, route) {
    if (recipient !== u)
      add("notifications", { recipient, body, route, seen: false });
  }
  switch (action) {
    case "profile":
      Object.assign(find("people", u), {
        name: text("name", 90),
        role: text("role"),
        city: text("city", 100, false),
        bio: text("bio", 1600, false),
        skills: text("skills", 500, false),
        education: text("education", 500, false),
        experience: text("experience", 1600, false),
        portfolio: url("portfolio"),
        available: String(b.available) === "true",
      });
      return u;
    case "post": {
      const original = b.original ? find("posts", Number(b.original)) : null;
      const space = b.space ? find("spaces", Number(b.space)) : null;
      if (space) {
        if (space.kind === "Studio") own(space);
        else
          check(
            db.links.some(
              (l) =>
                l.kind === "join" && l.target === space.id && l.author === u,
            ),
            "Join first.",
          );
      }
      const id = add("posts", {
        original: original?.id || null,
        spaceid: space?.id || null,
        media: url("media"),
        body: text("body", 4000, !original),
      });
      if (original)
        notify(original.author, "reposted your update", "post/" + id);
      return id;
    }
    case "editPost":
    case "deletePost": {
      const post = find("posts");
      own(post);
      if (action === "editPost") post.body = text("body", 4000);
      else {
        db.posts = db.posts.filter((p) => p.id !== t);
        for (const p of db.posts) if (p.original === t) p.original = null;
        db.comments = db.comments.filter((c) => c.postid !== t);
        db.links = db.links.filter(
          (l) => l.target !== t || !["bookmark", "like"].includes(l.kind),
        );
        db.notifications = db.notifications.filter(
          (n) => n.route !== "post/" + t,
        );
      }
      break;
    }
    case "comment": {
      const p = find("posts");
      add("comments", { postid: t, body: text("body", 1000) });
      notify(p.author, "commented on your post", "post/" + t);
      break;
    }
    case "space": {
      const kind = text("kind", 20);
      check(["Group", "Studio", "Event"].includes(kind));
      const id = add("spaces", {
        kind,
        title: text("title"),
        body: text("body", 2400),
        dayofevent: kind === "Event" ? date("dayofevent") : "",
        link: url("link"),
      });
      db.links.push({ kind: "join", target: id, author: u });
      return id;
    }
    case "follow":
    case "endorse":
    case "join":
    case "saveJob":
    case "like":
    case "bookmark": {
      const table = {
        follow: "people",
        endorse: "people",
        join: "spaces",
        saveJob: "jobs",
        like: "posts",
        bookmark: "posts",
      }[action];
      const row = find(table);
      check(table !== "people" || t !== u, "Choose another member.");
      const prior = db.links.findIndex(
        (l) => l.author === u && l.target === t && l.kind === action,
      );
      if (prior >= 0) db.links.splice(prior, 1);
      else {
        db.links.push({ author: u, target: t, kind: action });
        if (action === "like")
          notify(row.author, "liked your post", "post/" + t);
        if (table === "people")
          notify(
            t,
            action === "follow" ? "followed you" : "endorsed your profile",
            "person/" + u,
          );
      }
      break;
    }
    case "invite":
    case "remove":
    case "accept":
    case "message":
    case "seen": {
      check(t !== u && !find("people").sample, "Choose a registered member.");
      const lowid = Math.min(t, u),
        highid = Math.max(t, u);
      const c = db.connections.find(
        (x) => x.lowid === lowid && x.highid === highid,
      );
      if (action === "invite") {
        check(!c, "Invitation already exists.", 409);
        db.connections.push({ lowid, highid, sender: u, accepted: false });
        notify(t, "wants to connect", "network");
      } else if (action === "accept") {
        check(c?.sender === t && !c.accepted, "No pending invitation.");
        c.accepted = true;
        notify(t, "accepted your invitation", "person/" + u);
      } else if (action === "remove")
        db.connections = db.connections.filter((x) => x !== c);
      else if (action === "seen") {
        for (const m of db.messages)
          if (m.author === t && m.recipient === u) m.seen = true;
      } else {
        check(c?.accepted, "Connect before messaging.");
        add("messages", {
          recipient: t,
          body: text("body", 3000),
          seen: false,
        });
      }
      break;
    }
    case "read":
      for (const n of db.notifications) if (n.recipient === u) n.seen = true;
      return u;
    case "job": {
      const image = Number(b.image);
      check(
        Number.isInteger(image) && image >= 0 && image < 6,
        "Choose a cover.",
      );
      const job = {
        image,
        role: text("role"),
        title: text("title"),
        category: text("category", 60),
        city: text("city"),
        pay: text("pay"),
        deadline: date("deadline"),
        body: text("body", 4000),
      };
      if (!b.id) return add("jobs", { ...job, closed: false });
      const previous = find("jobs");
      own(previous);
      Object.assign(previous, job);
      break;
    }
    case "close": {
      const job = find("jobs");
      own(job);
      job.closed = !job.closed;
      break;
    }
    case "apply": {
      const j = find("jobs");
      check(j.author !== u, "You created this role.");
      check(!j.closed && j.deadline >= day(now), "Applications closed.");
      check(
        !db.applications.some((a) => a.author === u && a.jobid === t),
        "Already applied.",
        409,
      );
      const id = add("applications", {
        jobid: t,
        status: "Submitted",
        body: text("body", 2000),
        reel: url("reel"),
      });
      notify(j.author, "applied for " + j.role, "job/" + t);
      return id;
    }
    case "decision": {
      const a = find("applications");
      own(find("jobs", a.jobid));
      check(
        (a.status === "Submitted" && b.status === "Shortlisted") ||
          (a.status === "Shortlisted" &&
            ["Accepted", "Rejected"].includes(b.status)),
        "Invalid decision.",
      );
      a.status = b.status;
      notify(
        a.author,
        "updated your application to " + a.status,
        "applications",
      );
      break;
    }
    default:
      check(false, "Unknown action", 404);
  }
  return t;
}
