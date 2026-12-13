import React, { useEffect, useState, useRef } from "react";
import {
  Plus,
  UserPlus,
  Send,
  Check,
  MapPin,
  ArrowUpRight,
} from "lucide-react";
import {
  useFilm,
  Avatar,
  Copy,
  Who,
  Empty,
  Follow,
  Tile,
  Tabs,
  time,
  date,
  More,
} from "./shared";
import { Composer, Post } from "./feed";

function relation(db, id) {
  return db.connections.find((c) => [c.lowid, c.highid].includes(id));
}
function Connect({ p }) {
  const { db, act, me } = useFilm();
  const link = relation(db, p.id);
  if (p.sample) return <Follow p={p} />;
  if (p.id === me?.id) return null;
  const press = (action) => act(action, { id: p.id });
  if (!link)
    return (
      <button className="outline" onClick={() => press("invite")}>
        <UserPlus />
        Connect
      </button>
    );
  if (link.accepted)
    return (
      <a className="btn" href={"#messages/" + p.id}>
        Message
      </a>
    );
  if (link.sender === db.uid)
    return (
      <button className="secondary" onClick={() => press("remove")}>
        Withdraw
      </button>
    );
  return (
    <div className="row">
      <button onClick={() => press("accept")}>Accept</button>
      <button className="plain" onClick={() => press("remove")}>
        Decline
      </button>
    </div>
  );
}
export function People() {
  const { db, me, has } = useFilm();
  const [filter, set] = useState("Discover"),
    [q, query] = useState("");
  const pending = db.connections.filter(
    (c) => !c.accepted && c.sender !== db.uid,
  );
  const list = db.people.filter((p) => {
    if (
      p.id === db.uid ||
      ![p.name, p.city, p.role, p.skills]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase())
    )
      return false;
    const link = relation(db, p.id);
    return filter === "Connections"
      ? link?.accepted
      : filter === "Invitations"
        ? link && !link.accepted
        : filter === "Following"
          ? has("follow", p.id)
          : true;
  });
  return (
    <>
      <h2>My network</h2>
      {pending.length > 0 && filter !== "Invitations" && (
        <button className="secondary" onClick={() => set("Invitations")}>
          Review invitations ({pending.length})
        </button>
      )}
      <Tabs
        items={["Discover", "Connections", "Invitations", "Following"]}
        value={filter}
        set={set}
      />
      <input
        aria-label="Find people"
        type="search"
        placeholder="Search people, roles, cities or skills"
        value={q}
        onChange={(e) => query(e.target.value)}
      />
      {!list.length && <Empty>No people here yet.</Empty>}
      <div className="cards">
        {list.map((p) => (
          <article key={p.id} className="box person">
            <a href={"#person/" + p.id}>
              <Avatar p={p} size={78} />
              <h3>{p.name}</h3>
              <p>{p.role}</p>
              <small>
                {p.city}
                {p.available ? " · Open to work" : ""}
              </small>
            </a>
            <Connect p={p} />
          </article>
        ))}
      </div>
    </>
  );
}
export function Person({ p }) {
  const { db, me, open, act, has, count } = useFilm();
  if (!p) return <Empty>Profile unavailable.</Empty>;
  const mine = p.id === db.uid;
  return (
    <>
      <div className="box profile">
        <div className="banner" />
        <Avatar p={p} size={90} />
        <h2>{p.name}</h2>
        <p>
          {p.role}
          {p.city && " · " + p.city}
        </p>
        <small>
          {count("follow", p.id)} followers · {count("endorse", p.id)}{" "}
          endorsements {p.available && " · Open to work"}{" "}
          {p.sample && " · Sample profile"}
        </small>
        <div className="row wrapline">
          {mine ? (
            <button onClick={() => open("profile", me)}>Edit profile</button>
          ) : (
            <>
              <Connect p={p} />
              {!p.sample && <Follow p={p} />}
              <button
                className="secondary"
                onClick={() => act("endorse", { id: p.id })}
              >
                {has("endorse", p.id) ? "Endorsed" : "Endorse"}
              </button>
              {relation(db, p.id)?.accepted && (
                <button
                  className="plain"
                  onClick={() =>
                    confirm("Remove connection?") && act("remove", { id: p.id })
                  }
                >
                  Remove connection
                </button>
              )}
            </>
          )}
          {p.portfolio && (
            <a
              href={p.portfolio}
              rel="noreferrer"
              target="_blank"
              className="text"
            >
              Portfolio ↗
            </a>
          )}
        </div>
      </div>
      {["bio", "experience", "education", "skills"].map(
        (k, i) =>
          p[k] && (
            <Tile
              key={k}
              title={["About", "Experience", "Education", "Skills"][i]}
            >
              <Copy value={p[k]} />
            </Tile>
          ),
      )}
      <h3>Activity</h3>
      {db.posts
        .filter((post) => post.author === p.id)
        .map((post) => (
          <Post post={post} key={post.id} />
        ))}
    </>
  );
}
export function Messages() {
  const { db, id, person, act } = useFilm();
  const connected = db.connections
    .filter((c) => c.accepted)
    .map((c) => person(c.lowid === db.uid ? c.highid : c.lowid));
  const other = connected.find((p) => p.id === id) || connected[0];
  const messages = db.messages.filter(
    (m) => m.author === other?.id || m.recipient === other?.id,
  );
  const unread = messages.filter(
    (m) => m.recipient === db.uid && !m.seen,
  ).length;
  const log = useRef();
  useEffect(() => {
    if (unread) act("seen", { id: other.id });
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [other?.id, messages.length, unread]);
  if (!other)
    return (
      <Empty>
        Connect with someone to start a conversation.
        <More path="network">Find people</More>
      </Empty>
    );
  return (
    <>
      <h2>Messages</h2>
      <div className="box inbox">
        <section>
          {connected.map((p) => (
            <a
              className={"row who " + (p === other ? "chosen" : "")}
              key={p.id}
              href={"#messages/" + p.id}
            >
              <Avatar p={p} />
              {p.name}
              {db.messages.some((m) => m.author === p.id && !m.seen) && " •"}
            </a>
          ))}
        </section>
        <div className="stack" key={other.id}>
          <Who p={other} />
          <div ref={log} className="thread">
            {messages.map((m) => (
              <div
                key={m.id}
                className={m.author === db.uid ? "bubble sent" : "bubble"}
              >
                <Copy value={m.body} />
                <small>
                  {time(m.created)}
                  {m.author === db.uid && m.seen ? " · Seen" : ""}
                </small>
              </div>
            ))}
          </div>
          <form
            className="row"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = e.currentTarget;
              if (
                await act("message", {
                  id: other.id,
                  body: f.elements.body.value,
                })
              )
                f.reset();
            }}
          >
            <input
              className="flex"
              name="body"
              aria-label="Message"
              placeholder="Write a message"
              required
              maxLength={3000}
            />
            <button aria-label="Send">
              <Send />
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
export function Notifications() {
  const { db, act, person } = useFilm();
  return (
    <Tile
      title="Notifications"
      action={
        db.notifications.some((n) => !n.seen) && (
          <button className="text" onClick={() => act("read")}>
            Mark all read
          </button>
        )
      }
    >
      {db.notifications.map((n) => (
        <a
          key={n.id}
          className={"row who " + (!n.seen ? "chosen" : "")}
          href={"#" + n.route}
        >
          <Avatar p={person(n.author)} />
          <div>
            <strong>{person(n.author).name}</strong> {n.body}
            <small>{time(n.created)}</small>
          </div>
        </a>
      ))}
      {!db.notifications.length && <p>You’re all caught up.</p>}
    </Tile>
  );
}
export function Spaces() {
  const { page, db, open } = useFilm();
  const kind = { groups: "Group", events: "Event", studios: "Studio" }[page];
  const list = db.spaces.filter((s) => s.kind === kind);
  return (
    <>
      <div className="row spread">
        <h2>{kind}s</h2>
        <button onClick={() => open(kind)}>
          <Plus />
          Create {kind.toLowerCase()}
        </button>
      </div>
      {list.map((s) => (
        <Tile key={s.id} title={s.title}>
          <Copy value={s.body} />
          <More path={"space/" + s.id}>
            {s.dayofevent ? date(s.dayofevent) : "View " + kind.toLowerCase()}
          </More>
        </Tile>
      ))}
      {!list.length && <Empty>Create the first {kind.toLowerCase()}.</Empty>}
    </>
  );
}
export function Space({ item: s }) {
  const { db, act, count, has, person } = useFilm();
  if (!s) return <Empty>Page unavailable.</Empty>;
  const joined = has("join", s.id);
  return (
    <>
      <Tile title={s.title}>
        <small>
          {s.kind} by {person(s.author).name} · {count("join", s.id)}{" "}
          {s.kind === "Event" ? "attending" : "members"}
        </small>
        {s.dayofevent && <p>{date(s.dayofevent)}</p>}
        <Copy value={s.body} />
        <div className="row">
          {s.author !== db.uid && (
            <button onClick={() => act("join", { id: s.id })}>
              {s.kind === "Event"
                ? joined
                  ? "Cancel RSVP"
                  : "RSVP"
                : s.kind === "Studio"
                  ? joined
                    ? "Unfollow"
                    : "Follow"
                  : joined
                    ? "Leave group"
                    : "Join group"}
            </button>
          )}
          {s.link && (
            <a href={s.link} target="_blank" rel="noreferrer" className="text">
              Open website ↗
            </a>
          )}
        </div>
      </Tile>
      {(s.author === db.uid || (joined && s.kind !== "Studio")) && (
        <Composer space={s.id} />
      )}
      {db.posts
        .filter((p) => p.spaceid === s.id)
        .map((p) => (
          <Post key={p.id} post={p} />
        ))}
    </>
  );
}
