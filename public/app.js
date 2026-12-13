const $ = (s) => document.querySelector(s);
const main = $("main"),
  modal = $("dialog");
const types = [
  "Feature Film",
  "Short Film",
  "Web Series",
  "Documentary",
  "Commercial",
  "Music Video",
  "Other",
];
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icon = (name) =>
  `<svg aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`;
const action = (cmd, label, cls = "primary") =>
  `<button type="button" data-act="${cmd}" class="${cls}">${label}</button>`;
const options = (items, current) =>
  items
    .map((x) => `<option ${x === current ? "selected" : ""}>${x}</option>`)
    .join("");
const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const date = (d) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const state = (j) =>
  j.status === "CLOSED" ? "Closed" : j.deadline < today() ? "Expired" : "Open";
const badge = (s) =>
  `<span class="badge ${s}">${s[0] + s.slice(1).toLowerCase()}</span>`;
let me,
  timer,
  serial = 0,
  pending,
  current,
  query = {},
  page = 0;
const route = () => location.hash.slice(1) || "discover";
async function api(path, data, method = "POST") {
  const res = await fetch(
    "/api/" + path,
    data
      ? {
          method,
          headers: { "Content-Type": "application/json", "X-Filmin": "1" },
          body: JSON.stringify(data),
        }
      : {},
  );
  if (res.status === 204) return;
  const result = await res.json();
  if (!res.ok)
    throw Object.assign(new Error(result.error), { status: res.status });
  return result;
}
function toast(message) {
  clearTimeout(timer);
  $("#toast").textContent = message;
  timer = setTimeout(() => ($("#toast").textContent = ""), 3500);
}
function nav() {
  const links = {
    discover: "Discover",
    saved: "Saved",
    applications: "My applications",
    listings: "My listings",
  };
  $("header").innerHTML = `<div class="wrap bar">
 <a class="logo" href="#discover"><svg viewBox="0 0 36 36" aria-hidden="true"><path fill="currentColor" d="M8 3h28l-5 8H6zm-3 11h22l-5 8H3zM2 25h12l-5 8H0z"/></svg>filmin</a>
 <nav>${Object.entries(links)
   .map(
     ([k, v]) =>
       `<a href="#${k}" class="${route() === k ? "active" : ""}">${v}</a>`,
   )
   .join("")}</nav>
 <div class="account">${me ? action("profile", esc(me.name.slice(0, 2).toUpperCase()), "avatar") : action("login", "Log in", "plain")}
 ${action("post", icon("plus") + "Post a role")}</div></div>`;
}
function show(title, content) {
  modal.innerHTML = `<div class="row"><h2 id="modal-title">${esc(title)}</h2><button type="button" aria-label="Close" data-act="close" class="circle">${icon("x")}</button></div>
 ${content}<p class="error" role="alert"></p>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function card(j) {
  return `<article>
 <a href="#role/${j.id}" class="card">
 <div class="still"><img src="/${j.image}.webp" alt=""><span>${esc(j.type)}</span></div>
 <div class="copy">
 <h3>${esc(j.role)}</h3>
 <p>${esc(j.title)}</p>
 <div class="meta">${icon("map-pin")}${esc(j.location)}<i></i>${icon("wallet")}${esc(j.pay)}</div>
 <div class="meta bottom">${icon("calendar-days")}${state(j) === "Open" ? "Apply by " + date(j.deadline) : state(j)}${icon("arrow-up-right")}</div></div></a>
 <button class="save ${j.saved ? "on" : ""}" data-act="save:${j.id}" aria-label="Save ${esc(j.role)}" aria-pressed="${!!j.saved}">${icon("bookmark")}</button>
 </article>`;
}
function empty(title, desc, btn = action("discover", "Explore opportunities")) {
  return `<div class="empty">${icon("clapperboard")}<h2>${title}</h2><p>${desc}</p>${btn}</div>`;
}
function home() {
  main.innerHTML = `<section class="hero"><div class="wrap">
 <h1>Find your next <em>role.</em></h1>
 <p>Discover casting calls and crew opportunities across India.</p>
 <form id="search">
 <label>${icon("search")}<input name="keyword" aria-label="Search opportunities" placeholder="Role, project or keyword" value="${esc(query.keyword)}"></label>
 <label>${icon("map-pin")}<input name="location" aria-label="Location" placeholder="Any location" value="${esc(query.location)}"></label>
 <button class="primary">Search</button></form></div></section>
 <section class="wrap content"><div class="row"><h2>Open opportunities <small id="count"></small></h2>
 <select id="sort" aria-label="Sort opportunities"><option value="new">Newest first</option><option value="deadline" ${query.sort === "deadline" ? "selected" : ""}>Closing soon</option></select></div>
 <div class="filters">${["All", ...types].map((x, i) => action("type:" + i, x, (query.type || "All") === x ? "chip selected" : "chip")).join("")}
 ${action("filter", icon("sliders-horizontal") + (query.role ? "Filters •" : "Filters"), "outline")}</div>
 <div id="results" aria-live="polite"></div></section>`;
  return results();
}
async function results() {
  const ticket = ++serial;
  const data = await api(
    "opportunities?" + new URLSearchParams({ ...query, page, size: 6 }),
  );
  if (ticket !== serial) return;
  $("#count").textContent = data.total;
  $("#results").innerHTML = data.items.length
    ? `<div class="grid">${data.items.map(card).join("")}</div>
 <div class="pages">${page ? action("prev", "Previous", "outline") : ""}${(page + 1) * 6 < data.total ? action("next", "Next page", "outline") : ""}</div>`
    : empty(
        "No open roles found",
        "Try a different search or post a role.",
        action("reset", "Reset filters", "outline") +
          action("post", "Post a role"),
      );
}
const field = (
  name,
  label,
  value = "",
  type = "text",
  extra = 'required maxlength="100"',
) =>
  `<label>${label}${type === "area" ? `<textarea name="${name}" ${extra}>${esc(value)}</textarea>` : `<input type="${type}" name="${name}" value="${esc(value)}" ${extra}>`}</label>`;
const form = (id, html, label) =>
  `<form id="${id}">${html}<button class="primary">${label}</button></form>`;
const roleFields = (p) =>
  field("name", "Full name", p.name) + field("role", "Primary role", p.role);
function auth(register = false) {
  const title = register ? "Create account" : "Log in";
  show(
    title,
    form(
      register ? "register" : "login",
      (register ? roleFields({}) : "") +
        field("email", "Email", "", "email", 'required maxlength="254"') +
        field(
          "password",
          "Password (8+ characters)",
          "",
          "password",
          'required minlength="8" maxlength="256"',
        ),
      title,
    ) +
      (register
        ? action("login", "Already registered? Log in", "plain")
        : action("register", "New to Filmin? Create account", "plain")),
  );
}
function profile() {
  show(
    "My profile",
    form(
      "profile",
      roleFields(me) +
        field("location", "Location", me.location, "text", 'maxlength="100"') +
        field(
          "years",
          "Years of experience",
          me.years,
          "number",
          'min="0" max="100" required',
        ) +
        field("skills", "Skills", me.skills, "text", 'maxlength="300"') +
        field("bio", "About me", me.bio, "area", 'maxlength="1500"') +
        field(
          "portfolio",
          "Portfolio links (one per line)",
          me.portfolio,
          "area",
          'maxlength="2000"',
        ) +
        "<small>Your profile and portfolio are public. Your email is shared only with creators you apply to.</small>",
      "Save profile",
    ) + action("logout", "Log out", "plain"),
  );
}
function editor(j = {}) {
  show(
    j.id ? "Edit role" : "Post a role",
    form(
      "editor",
      field("title", "Project title", j.title) +
        field("role", "Role needed", j.role) +
        `<label>Project type<select name="type">${options(types, j.type)}</select></label>` +
        field("location", "Location", j.location) +
        field("pay", "Compensation", j.pay) +
        field(
          "deadline",
          "Apply by (India time)",
          j.deadline,
          "date",
          'required min="' + today() + '"',
        ) +
        field(
          "description",
          "Project and role description",
          j.description,
          "area",
          'required maxlength="4000"',
        ) +
        `<fieldset><legend>Cover image</legend>${["Field", "City", "Camera", "Beach", "Dance", "Road"].map((v, i) => `<label><input type="radio" name="image" value="${i}" ${(j.image ?? 0) === i ? "checked" : ""}><img alt="${v}" src="/${i}.webp"></label>`).join("")}</fieldset>
 <input type="hidden" name="id" value="${j.id || ""}">`,
      j.id ? "Save changes" : "Publish role",
    ),
  );
}

function person(p) {
  return `<strong>${esc(p.name)} · ${esc(p.role)}</strong>
 <p>${esc(p.location)} · ${p.years} years of experience</p>
 <p>${esc(p.skills)}</p><p class="lines">${esc(p.bio)}</p>
 ${
   p.portfolio
     ? p.portfolio
         .split(String.fromCharCode(10))
         .map(
           (url, i) =>
             `<a class="link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Portfolio ${i + 1} ↗</a>`,
         )
         .join(" ")
     : ""
 }`;
}
function review(a) {
  const buttons =
    a.status === "SUBMITTED"
      ? [["SHORTLISTED", "Shortlist"]]
      : a.status === "SHORTLISTED"
        ? [
            ["ACCEPTED", "Accept"],
            ["REJECTED", "Reject"],
          ]
        : [];
  return `<section class="box">${badge(a.status)}<p>${person(a)}</p>
 <p>${esc(a.email)}</p><hr><p class="lines">${esc(a.message)}</p>
 ${a.reel ? `<a class="link" rel="noopener noreferrer" target="_blank" href="${esc(a.reel)}">View reel ↗</a>` : ""}
 <div class="buttons">${buttons.map(([s, v], i) => action("decide:" + a.id + ":" + s, v, i ? "outline" : "primary")).join("")}</div></section>`;
}
function detail(j, apps) {
  const own = me?.id === j.owner;
  return `<section class="wrap content narrow">
 <a href="#discover" class="back">${icon("arrow-left")} Discover</a>
 <div class="box"><img class="cover" src="/${j.image}.webp" alt="">
 <div class="row"><h2>${esc(j.role)}</h2>${badge(state(j))}</div>
 <p>${esc(j.title)} · ${j.type} · ${esc(j.location)}</p>
 <strong>${esc(j.pay)} · Apply by ${date(j.deadline)}</strong>
 <p class="lines">${esc(j.description)}</p>
 ${action("creator:" + j.owner, "Posted by " + esc(j.name), "plain")}
 ${j.sample ? "<p>Sample listing for testing. No hiring team will receive your submission.</p>" : ""}
 <div class="buttons">${
   own
     ? action("edit", "Edit role") +
       action(
         "toggle",
         j.status === "OPEN" ? "Close role" : "Reopen role",
         "outline",
       )
     : (j.decision
         ? badge(j.decision)
         : state(j) === "Open"
           ? action("apply", "Apply now")
           : "") +
       action(
         "save:" + j.id,
         j.saved ? "Remove from saved" : "Save role",
         "outline",
       )
 }</div></div>
 ${own ? `<h2>Applicants (${apps.length})</h2>${apps.map(review).join("") || "<p>No applications yet.</p>"}` : ""}</section>`;
}
function dashboard(j) {
  return `<a href="#role/${j.id}" class="box listing"><img src="/${j.image}.webp" alt=""><div><h3>${esc(j.role)}</h3>
 <p>${esc(j.title)} · ${esc(j.location)}</p>
 ${j.decision ? "Applied " + date(j.submitted.slice(0, 10)) : j.applicants + " applicants · Review →"}</div>${badge(j.decision || state(j))}</a>`;
}
async function render() {
  const ticket = ++serial;
  nav();
  const [view, id] = route().split("/");
  try {
    if (view === "discover") return await home();
    if (view === "role" && Number.isSafeInteger(Number(id))) {
      const j = await api("opportunities/" + Number(id));
      const apps =
        me?.id === j.owner
          ? await api("opportunities/" + j.id + "/applications")
          : [];
      if (ticket === serial) {
        current = j;
        main.innerHTML = detail(j, apps);
      }
      return;
    }
    const sections = {
      saved: [
        "Saved roles",
        "saved",
        "Use the bookmark on any role to save it here.",
      ],
      applications: [
        "My applications",
        "applications/mine",
        "Apply for a role to track its status here.",
      ],
      listings: [
        "My listings",
        "opportunities/mine",
        "Post an opportunity to start reviewing applicants.",
      ],
    };
    if (!Object.hasOwn(sections, view)) return go("discover");
    const [title, path, help] = sections[view];
    if (!me) {
      main.innerHTML = empty(
        title,
        "Log in to access your workspace.",
        action("login", "Log in"),
      );
      auth();
      return;
    }
    const rows = await api(path);
    if (ticket !== serial) return;
    main.innerHTML = `<section class="wrap content"><h2>${title}</h2>
 ${
   !rows.length
     ? empty(
         "Nothing here yet",
         help,
         view === "listings" ? action("post", "Post a role") : undefined,
       )
     : view === "saved"
       ? '<div class="grid">' + rows.map(card).join("") + "</div>"
       : rows.map(dashboard).join("")
 }</section>`;
  } catch (e) {
    if (ticket === serial)
      main.innerHTML = empty(
        "Could not load this page",
        esc(e.message),
        action("retry", "Try again"),
      );
  }
}
function go(to) {
  if (route() === to) return render();
  location.hash = to;
}
function failed(e) {
  if (e.status === 401 && me) {
    me = null;
    nav();
    auth();
  }
  if (modal.open) $(".error").textContent = e.message;
  else toast(e.message);
}
async function act(key, button) {
  const [cmd, id, status] = key.split(":");
  if (["post", "save", "apply"].includes(cmd) && !me) {
    pending = key;
    return auth();
  }
  switch (cmd) {
    case "close":
      pending = null;
      return modal.close();
    case "discover":
      return go("discover");
    case "retry":
      return render();
    case "login":
      return auth();
    case "register":
      return auth(true);
    case "profile":
      return profile();
    case "logout":
      await api("auth/logout", {});
      me = null;
      modal.close();
      return go("discover");
    case "post":
      return editor();
    case "edit":
      return editor(current);
    case "creator":
      return show("Creator profile", person(await api("profiles/" + id)));
    case "toggle":
      await api(
        "opportunities/" + current.id + "/status",
        { status: current.status === "OPEN" ? "CLOSED" : "OPEN" },
        "PATCH",
      );
      return render();
    case "decide":
      if (
        ["ACCEPTED", "REJECTED"].includes(status) &&
        !confirm(
          "Mark this application as " +
            status.toLowerCase() +
            "? This decision is final.",
        )
      )
        return;
      await api("applications/" + id + "/status", { status }, "PATCH");
      return render();
    case "save": {
      const saved = button?.classList.contains("save")
        ? button.getAttribute("aria-pressed") === "true"
        : current?.id === Number(id) && current.saved;
      const j = await api("saved/" + id, { saved: !saved }, "PUT");
      toast(j.saved ? "Role saved" : "Removed from saved");
      if (button?.classList.contains("save") && route() === "discover") {
        button.classList.toggle("on", !!j.saved);
        button.setAttribute("aria-pressed", String(!!j.saved));
        return;
      }
      return render();
    }
    case "filter":
      return show(
        "Filter opportunities",
        form(
          "filters",
          field("role", "Role", query.role, "text", 'maxlength="100"') +
            field(
              "location",
              "Location",
              query.location,
              "text",
              'maxlength="100"',
            ),
          "Apply filters",
        ) + action("reset", "Reset all", "plain"),
      );
    case "reset":
      modal.close();
      query = {};
      page = 0;
      return home();
    case "type":
      query.type = types[Number(id) - 1] || "";
      page = 0;
      return home();
    case "next":
    case "prev":
      page += cmd === "next" ? 1 : -1;
      await results();
      $(".content").scrollIntoView();
      return;
    case "apply":
      if (current.decision || current.owner === me.id)
        return toast("You already applied or created this role.");
      return show(
        "Apply for " + current.role,
        form(
          "apply",
          field(
            "message",
            "Cover message",
            "",
            "area",
            'required maxlength="2000"',
          ) +
            field(
              "reel",
              "Showreel URL (optional)",
              "",
              "url",
              'maxlength="500"',
            ) +
            "<small>The creator receives your profile and email with this application.</small>",
          "Submit application",
        ),
      );
  }
}
async function submit(f) {
  const data = Object.fromEntries(new FormData(f));
  switch (f.getAttribute("id")) {
    case "register":
    case "login": {
      me = await api("auth/" + f.id, data);
      modal.close();
      const resume = pending;
      pending = null;
      await render();
      if (resume) await act(resume);
      return;
    }
    case "profile":
      me = await api(
        "profiles/me",
        { ...data, years: Number(data.years) },
        "PUT",
      );
      toast("Profile saved");
      break;
    case "editor": {
      const job = await api(
        "opportunities" + (data.id ? "/" + data.id : ""),
        { ...data, image: Number(data.image) },
        data.id ? "PUT" : "POST",
      );
      modal.close();
      toast(data.id ? "Changes saved" : "Role published");
      return go("role/" + job.id);
    }
    case "search":
    case "filters":
      query = { ...query, ...data };
      page = 0;
      modal.close();
      return home();
    case "apply":
      await api("opportunities/" + current.id + "/applications", data);
      toast("Application submitted");
      break;
  }
  modal.close();
  await render();
}
document.addEventListener("click", async (e) => {
  const button = e.target.closest("[data-act]");
  if (!button) return;
  button.disabled = true;
  try {
    await act(button.dataset.act, button);
  } catch (e) {
    failed(e);
  } finally {
    button.disabled = false;
  }
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const button = e.submitter;
  if (button) button.disabled = true;
  try {
    await submit(e.target);
  } catch (e) {
    failed(e);
  } finally {
    if (button) button.disabled = false;
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "sort") {
    query.sort = e.target.value;
    page = 0;
    results().catch(failed);
  }
});
modal.oncancel = () => (pending = null);
window.onhashchange = () => {
  pending = null;
  modal.close();
  window.scrollTo(0, 0);
  render();
};
try {
  me = await api("auth/me");
} catch (e) {
  if (e.status !== 401) toast(e.message);
}
render();
setInterval(() => {
  if (me && route() === "applications" && !modal.open && !document.hidden)
    render();
}, 30000);
