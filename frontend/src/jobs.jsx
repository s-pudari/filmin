import React, { useState } from "react";
import { Bookmark, MapPin, Wallet, Plus, ArrowLeft } from "lucide-react";
import {
  useFilm,
  Copy,
  Tile,
  Who,
  Empty,
  date,
  jobTypes,
  More,
} from "./shared";

function state(j, db) {
  return j.closed ? "Closed" : j.deadline < db.today ? "Expired" : "Open";
}
function Save({ job }) {
  const { has, act } = useFilm();
  return (
    <button
      className="round outline"
      aria-pressed={has("saveJob", job.id)}
      aria-label="Save job"
      onClick={() => act("saveJob", { id: job.id })}
    >
      <Bookmark />
    </button>
  );
}
export function Jobs() {
  const { page, db, open, has } = useFilm();
  const [search, set] = useState(""),
    [type, choose] = useState(""),
    [order, sort] = useState("Latest"),
    [limit, more] = useState(6);
  const applied = (j) =>
    db.applications.find((a) => a.jobid === j.id && a.author === db.uid);
  let list = db.jobs.filter((j) =>
    page === "applications"
      ? applied(j)
      : page === "listings"
        ? j.author === db.uid
        : page === "saved"
          ? has("saveJob", j.id)
          : state(j, db) === "Open",
  );
  list = list.filter(
    (j) =>
      (!type || j.category === type) &&
      [j.title, j.role, j.city, j.body]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  if (order !== "Latest")
    list.sort((a, b) => a.deadline.localeCompare(b.deadline));
  return (
    <>
      <div className="row spread">
        <h2>
          {
            {
              jobs: "Explore jobs",
              applications: "My applications",
              listings: "My listings",
              saved: "Saved jobs",
            }[page]
          }
        </h2>
        <button onClick={() => open("job")}>
          <Plus />
          Post a role
        </button>
      </div>
      <div className="row wrapline filters">
        <input
          type="search"
          className="flex"
          aria-label="Find jobs"
          placeholder="Role, project or city"
          value={search}
          onChange={(e) => set(e.target.value)}
        />
        <select
          aria-label="Category"
          value={type}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">All projects</option>
          {jobTypes.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select
          aria-label="Sort"
          value={order}
          onChange={(e) => sort(e.target.value)}
        >
          <option>Latest</option>
          <option>Closing soon</option>
        </select>
      </div>
      <div className="cards jobs">
        {list.slice(0, limit).map((j) => (
          <article key={j.id} className="box jobcard">
            <a href={"#job/" + j.id}>
              <img src={"/" + j.image + ".webp"} alt="" />
              <section>
                <small>
                  {j.category} · {j.title}
                </small>
                <h3>{j.role}</h3>
                <p className="row">
                  <MapPin />
                  {j.city}
                </p>
                <p className="row">
                  <Wallet />
                  {j.pay}
                </p>
                <strong>
                  {page === "listings"
                    ? db.applications.filter((a) => a.jobid === j.id).length +
                      " applicants · "
                    : ""}
                  {applied(j)?.status ||
                    (state(j, db) === "Open"
                      ? "Apply by " + date(j.deadline)
                      : state(j, db))}
                </strong>
              </section>
            </a>
            <Save job={j} />
          </article>
        ))}
      </div>
      {!list.length && (
        <Empty>
          No roles here yet.{" "}
          {page !== "jobs" && <More path="jobs">Explore jobs</More>}
        </Empty>
      )}
      {limit < list.length && (
        <button onClick={() => more(limit + 6)}>Load more</button>
      )}
    </>
  );
}
export function Job({ job: j }) {
  const { db, person, open, act } = useFilm();
  if (!j) return <Empty>Job unavailable.</Empty>;
  const mine = j.author === db.uid,
    apps = db.applications.filter((a) => a.jobid === j.id),
    creator = person(j.author);
  return (
    <>
      <a className="row text" href="#jobs">
        <ArrowLeft />
        All jobs
      </a>
      <section className="box detail">
        <img className="cover" src={"/" + j.image + ".webp"} alt="" />
        <div className="row spread">
          <h2>{j.role}</h2>
          <Save job={j} />
        </div>
        <p>
          {j.title} · {j.category} · {j.city}
        </p>
        <strong>
          {j.pay} · Apply by {date(j.deadline)}
        </strong>
        <Copy value={j.body} />
        <Who p={creator} />
        {creator.sample && (
          <small>Example role. Applications here are for testing only.</small>
        )}
        <div className="row wrapline">
          {mine ? (
            <>
              <button onClick={() => open("job", j)}>Edit role</button>
              <button
                className="outline"
                onClick={() => act("close", { id: j.id })}
              >
                {j.closed ? "Reopen role" : "Close role"}
              </button>
            </>
          ) : apps.length ? (
            <strong>{apps[0].status}</strong>
          ) : state(j, db) === "Open" ? (
            <button onClick={() => open("apply", j)}>Apply now</button>
          ) : (
            <strong>{state(j, db)}</strong>
          )}
        </div>
      </section>
      {mine && (
        <>
          <h3>Applicants ({apps.length})</h3>
          {apps.map((a) => (
            <section className="box stack" key={a.id}>
              <Who p={person(a.author)} />
              <small>{a.email}</small>
              <Copy value={a.body} />
              {a.reel && (
                <a
                  className="text"
                  href={a.reel}
                  target="_blank"
                  rel="noreferrer"
                >
                  Showreel ↗
                </a>
              )}
              <strong>{a.status}</strong>
              <div className="row">
                {(a.status === "Submitted"
                  ? ["Shortlisted"]
                  : a.status === "Shortlisted"
                    ? ["Accepted", "Rejected"]
                    : []
                ).map((status) => (
                  <button
                    key={status}
                    onClick={() => {
                      if (
                        status === "Shortlisted" ||
                        confirm("Mark as " + status + "? This is final.")
                      )
                        act("decision", { id: a.id, status });
                    }}
                  >
                    {
                      {
                        Accepted: "Accept",
                        Rejected: "Reject",
                        Shortlisted: "Shortlist",
                      }[status]
                    }
                  </button>
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </>
  );
}
