import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  Users,
  BriefcaseBusiness,
  MessageCircle,
  Bell,
  Search,
  ChevronDown,
  Bookmark,
  Clapperboard,
  CalendarDays,
  Building2,
  FileText,
  Film,
  ArrowUpRight,
  LogOut,
  UserRound,
  Plus,
  Menu,
  X,
} from "lucide-react";
import { Context, Avatar, Who, Follow, Tile, More, Empty, go } from "./shared";
import { Feed, Post, Composer } from "./feed";
import {
  People,
  Person,
  Messages,
  Notifications,
  Spaces,
  Space,
} from "./network";
import { Jobs, Job } from "./jobs";
import Modals from "./modals";
import "@fontsource-variable/manrope";
import "./style.css";

const preview = import.meta.env.VITE_PREVIEW === "true";
const sections = [
  ["home", "Home", House],
  ["network", "Network", Users],
  ["jobs", "Jobs", BriefcaseBusiness],
  ["messages", "Messages", MessageCircle],
  ["notifications", "Alerts", Bell],
];
const shortcuts = [
  ["saved", "Saved items", Bookmark],
  ["applications", "My applications", FileText],
  ["listings", "My listings", Clapperboard],
  ["groups", "Groups", Users],
  ["events", "Events", CalendarDays],
  ["studios", "Studios", Building2],
];
const privatePages = [
  "messages",
  "notifications",
  "saved",
  "applications",
  "listings",
];
const route = () => location.hash.slice(1) || "home";
async function request(path, body) {
  const r = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Filmin": "1" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  if (!r.headers.get("Content-Type")?.includes("json"))
    throw Error("The Java service is unavailable.");
  const data = await r.json();
  if (!r.ok)
    throw Object.assign(Error(data.error || "Please try again."), {
      status: r.status,
    });
  return data;
}
function previewData(data) {
  const offset = Date.now() - data.posts[0].created - 3600000;
  return {
    ...data,
    today: new Date().toISOString().slice(0, 10),
    posts: data.posts.map((p) => ({ ...p, created: p.created + offset })),
    jobs: data.jobs.map((j, i) => ({
      ...j,
      deadline: new Date(Date.now() + (12 + i * 2) * 86400000)
        .toISOString()
        .slice(0, 10),
    })),
  };
}
function App() {
  const [db, setDB] = useState(null),
    [url, setUrl] = useState(route),
    [modal, setModal] = useState(null),
    [menu, setMenu] = useState(false);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const version = useRef(0),
    timer = useRef(),
    pending = useRef(null);
  const [page, key] = url.split("/"),
    id = Number(key);
  const people = db?.people || [],
    person = (n) => people.find((x) => x.id === n),
    me = person(db?.uid);
  function toast(t) {
    clearTimeout(timer.current);
    setNotice(t);
    timer.current = setTimeout(() => setNotice(""), 3500);
  }
  async function refresh() {
    const v = ++version.current;
    const data = preview
      ? previewData((await import("./snapshot.json")).default)
      : await request("state");
    if (version.current === v) setDB(data);
  }
  useEffect(() => {
    const change = () => {
      setUrl(route());
      if (!preview) refresh().catch(() => toast("Unable to refresh. Try again."));
      window.scrollTo(0, 0);
      setMenu(false);
      close();
    };
    window.addEventListener("hashchange", change);
    refresh().catch((e) => setError(e.message));
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    if (!me) return;
    const t = setInterval(
      () => {
        if (!document.hidden && !modal && !busy)
          refresh().catch(() => toast("Network unavailable. Retrying…"));
      },
      page === "messages" ? 4500 : 25000,
    );
    return () => clearInterval(t);
  }, [me?.id, page, !!modal, busy]);
  function close() {
    setModal(null);
    setError("");
    pending.current = null;
  }
  function open(kind, data = {}) {
    setMenu(false);
    setError("");
    if (preview) return setModal({ kind: "preview" });
    if (!me && !["login", "register"].includes(kind)) {
      pending.current = { kind, data };
      setModal({ kind: "login" });
      return;
    }
    setModal({ kind, data });
  }
  async function act(action, data = {}, after) {
    if (preview || (!me && !action.startsWith("auth/"))) {
      open("login");
      return false;
    }
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      const result = await request(action, data);
      await refresh();
      const resume = pending.current;
      close();
      if (action === "auth/logout") {
        go("home");
        toast("Signed out");
      } else if (action.startsWith("auth/") && resume) setModal(resume);
      else if (after) after(result);
      return true;
    } catch (e) {
      if (e.status === 401 && me) {
        setDB({ ...db, uid: 0 });
        open("login");
      }
      if (modal) setError(e.message);
      else toast(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  if (!db)
    return (
      <div className="loading">
        {error ? (
          <>
            <p>{error}</p>
            <button onClick={() => location.reload()}>Retry</button>
          </>
        ) : (
          <div className="spinner" aria-label="Loading" />
        )}
      </div>
    );
  const has = (kind, target) =>
    db.links.some(
      (l) => l.kind === kind && l.author === db.uid && l.target === target,
    );
  const count = (kind, target) =>
    db.links.filter((l) => l.kind === kind && l.target === target).length;
  const unread = {
    messages: db.messages.filter((m) => !m.seen && m.recipient === db.uid)
      .length,
    notifications: db.notifications.filter((n) => !n.seen).length,
  };
  function content() {
    if (!me && privatePages.includes(page))
      return (
        <Empty>
          <h2>Sign in to see your {page}</h2>
          <button onClick={() => open("login")}>Sign in</button>
        </Empty>
      );
    switch (page) {
      case "home":
        return (
          <>
            <Composer />
            <Feed />
          </>
        );
      case "post":
        return <Post post={db.posts.find((p) => p.id === id)} expand />;
      case "network":
        return <People />;
      case "person":
        return <Person p={person(id)} />;
      case "messages":
        return <Messages />;
      case "notifications":
        return <Notifications />;
      case "groups":
      case "events":
      case "studios":
        return <Spaces />;
      case "space":
        return <Space item={db.spaces.find((x) => x.id === id)} />;
      case "job":
        return <Job job={db.jobs.find((x) => x.id === id)} />;
      case "jobs":
      case "applications":
      case "listings":
        return <Jobs />;
      case "saved":
        return (
          <>
            <Jobs />
            <Feed saved />
          </>
        );
      case "search":
        return <Results q={key} />;
      default:
        return (
          <Empty>
            <a href="#home">Back to home</a>
          </Empty>
        );
    }
  }
  const wide = [
    "jobs",
    "network",
    "messages",
    "search",
    "saved",
    "applications",
    "listings",
  ].includes(page);
  const links = shortcuts.map(([to, label, I]) => (
    <a
      key={to}
      className={page === to ? "current" : ""}
      href={"#" + to}
      onClick={() => setMenu(false)}
    >
      <I />
      {label}
    </a>
  ));
  return (
    <Context.Provider
      value={{
        db,
        me,
        person,
        has,
        count,
        act,
        open,
        close,
        error,
        busy,
        id,
        page,
        toast,
      }}
    >
      <header>
        <div className="wrap bar">
          <a href="#home" className="logo" aria-label="Filmin home">
            <svg viewBox="0 0 36 36" aria-hidden="true">
              <path d="M7 3H35L30 11H5ZM4 14H27L22 22H2ZM2 25H14L9 33H0Z" />
              <path fill="#80d99d" d="M7 3H15L10 11H5Z" />
            </svg>
            filmin
          </a>
          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault();
              let q = e.target.q.value.trim();
              if (q) go("search/" + encodeURIComponent(q));
            }}
          >
            <Search />
            <input
              type="search"
              name="q"
              placeholder="Search Filmin"
              aria-label="Search Filmin"
              maxLength="100"
            />
          </form>
          <nav>
            {sections.map(([to, label, I]) => (
              <a
                key={to}
                href={"#" + to}
                className={page === to ? "current" : ""}
              >
                <I />
                {label}
                {unread[to] > 0 && <b>{unread[to]}</b>}
              </a>
            ))}
          </nav>
          <div className="row account">
            {!me && <button onClick={() => open("login")}>Sign in</button>}
            <button
              className="plain"
              aria-label="Account and shortcuts"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {me ? (
                <>
                  <Avatar p={me} size={36} />
                  <ChevronDown />
                </>
              ) : (
                <Menu />
              )}
            </button>
          </div>
          {menu && (
            <>
              <div className="shield" onClick={() => setMenu(false)} />
              <section className="box dropdown">
                {me ? (
                  <a href={"#person/" + me.id} onClick={() => setMenu(false)}>
                    <UserRound />
                    View profile
                  </a>
                ) : (
                  <button onClick={() => open("register")}>Join Filmin</button>
                )}
                {links}
                {me && (
                  <button
                    className="plain"
                    onClick={() => {
                      setMenu(false);
                      act("auth/logout");
                    }}
                  >
                    <LogOut />
                    Sign out
                  </button>
                )}
              </section>
            </>
          )}
        </div>
      </header>
      <main className="wrap">
        {preview && (
          <div className="preview">
            Design preview · Sample data · Account features require the Spring
            Boot service
          </div>
        )}
        {page === "home" && (
          <section className="hero">
            <div className="eyebrow">
              <Film />
              THE FILM NETWORK
            </div>
            <h1>
              Where cinema <em>connects.</em>
            </h1>
            <p>Meet film professionals, discover roles and build your crew.</p>
            <div className="row">
              <a className="btn" href="#jobs">
                Explore jobs <ArrowUpRight />
              </a>
              <button className="secondary" onClick={() => open("job")}>
                <Plus />
                Post a role
              </button>
            </div>
          </section>
        )}
        <div className={"layout " + (wide ? "wide" : "")}>
          <aside className="left stack">
            {me && (
              <section className="box personal">
                <Who p={me} />
                <More path={"person/" + me.id}>View profile</More>
              </section>
            )}
            <section className="box shortcuts">
              <h3>My workspace</h3>
              {links}
            </section>
            <span className="copyright">
              © {new Date().getFullYear()} Filmin
            </span>
          </aside>
          <div className="stack center" key={url}>
            {content()}
          </div>
          {!wide && (
            <aside className="stack right">
              <Tile title="People to follow">
                {people
                  .filter((p) => p.id !== db.uid && !has("follow", p.id))
                  .slice(0, 4)
                  .map((p) => (
                    <Who key={p.id} p={p}>
                      <Follow p={p} compact />
                    </Who>
                  ))}
                <More path="network">View network</More>
              </Tile>
              <Tile title="Open roles">
                {db.jobs
                  .filter((j) => !j.closed && j.deadline >= db.today)
                  .slice(0, 3)
                  .map((j) => (
                    <a className="row who" href={"#job/" + j.id} key={j.id}>
                      <img
                        className="mini"
                        src={"/" + j.image + ".webp"}
                        alt=""
                      />
                      <div>
                        <strong>{j.role}</strong>
                        <small>
                          {j.city} · {j.category}
                        </small>
                      </div>
                    </a>
                  ))}
                <More path="jobs">All jobs</More>
              </Tile>
            </aside>
          )}
        </div>
      </main>
      {modal && <Modals key={modal.kind} {...modal} />}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </Context.Provider>
  );
}
function Results({ q }) {
  let value;
  try {
    value = decodeURIComponent(q || "");
  } catch {
    value = "";
  }
  const { db } = React.useContext(Context);
  const matches = (...parts) =>
    parts.join(" ").toLowerCase().includes(value.toLowerCase());
  const sections = [
    [
      "People",
      db.people
        .filter((p) => matches(p.name, p.role, p.city, p.skills))
        .map((p) => <Who key={p.id} p={p} />),
    ],
    [
      "Jobs",
      db.jobs
        .filter((j) => matches(j.title, j.city, j.role))
        .map((j) => (
          <More key={j.id} path={"job/" + j.id}>
            {j.role} · {j.title}
          </More>
        )),
    ],
    [
      "Communities",
      db.spaces
        .filter((s) => matches(s.title, s.body))
        .map((s) => (
          <More key={s.id} path={"space/" + s.id}>
            {s.title}
          </More>
        )),
    ],
    [
      "Posts",
      db.posts
        .filter((p) => matches(p.body))
        .map((p) => <Post key={p.id} post={p} />),
    ],
  ];
  return (
    <>
      <h2>Results for “{value}”</h2>
      {sections.every(([, r]) => !r.length) && (
        <Empty>No matches. Try a different keyword.</Empty>
      )}
      {sections.map(([name, rows]) =>
        rows.length ? (
          <Tile key={name} title={name}>
            {rows}
          </Tile>
        ) : null,
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
