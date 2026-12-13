import React, { useRef, useEffect } from "react";
import { X } from "lucide-react";
import { useFilm, go, jobTypes } from "./shared";
export default function Modals({ kind: k, data: d = {} }) {
  const { act, open, close, db, busy, error, toast } = useFilm();
  const dialog = useRef();
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  const input = (
    name,
    label,
    max = 100,
    type = "text",
    optional = false,
    value = d[name] || "",
  ) => {
    const props = {
      name,
      defaultValue: value,
      required: !optional,
      maxLength: max,
    };
    return (
      <label>
        {label}
        {type === "area" ? (
          <textarea {...props} />
        ) : (
          <input
            {...props}
            type={type}
            min={type === "date" ? db.today : undefined}
            minLength={type === "password" ? 8 : undefined}
            placeholder={type === "url" ? "https://" : undefined}
          />
        )}
      </label>
    );
  };
  const identity = (
    <>
      {input("name", "Full name", 90)}
      {input("role", "Professional role")}
    </>
  );
  const signup = k === "register",
    auth = signup || k === "login",
    space = ["Studio", "Group", "Event"].includes(k);
  let title,
    button,
    fields,
    action = k,
    extra = {},
    after = () => toast("Saved");
  if (auth) {
    title = button = signup ? "Join Filmin" : "Sign in";
    action = "auth/" + k;
    fields = (
      <>
        {signup && identity}
        {input("email", "Email", 254, "email")}
        {input("password", "Password · 8+ characters", 72, "password")}
      </>
    );
    after = () => toast(signup ? "Welcome to Filmin" : "Signed in");
  } else if (k === "profile") {
    title = "Edit profile";
    button = "Save changes";
    fields = (
      <>
        {identity}
        {input("city", "Location", 100, "text", true)}
        {input("bio", "About me", 1600, "area", true)}
        {input("skills", "Skills", 500, "text", true)}
        {input("experience", "Experience and credits", 1600, "area", true)}
        {input("education", "Education", 500, "area", true)}
        {input("portfolio", "Portfolio URL", 600, "url", true)}
        <label className="row">
          <input
            type="checkbox"
            name="available"
            value="true"
            defaultChecked={d.available}
          />
          Open to work
        </label>
        <small>These details are public.</small>
      </>
    );
  } else if (k === "job") {
    title = d.id ? "Edit role" : "Post a role";
    button = d.id ? "Save changes" : "Publish role";
    extra = { id: d.id };
    fields = (
      <>
        {input("title", "Project title")}
        {input("role", "Role needed")}
        <label>
          Project type
          <select name="category" defaultValue={d.category}>
            {jobTypes.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        {input("city", "Location")}
        {input("pay", "Compensation")}
        {input("deadline", "Apply by (India time)", 10, "date")}
        {input("body", "Description", 4000, "area")}
        <fieldset>
          <legend>Cover image</legend>
          {["Field", "Street", "Camera", "Beach", "Stage", "Road"].map(
            (name, i) => (
              <label key={i}>
                <input
                  type="radio"
                  name="image"
                  value={i}
                  defaultChecked={i === (d.image ?? 0)}
                />
                <img alt={name} src={"/" + i + ".webp"} />
              </label>
            ),
          )}
        </fieldset>
      </>
    );
    after = (r) => go("job/" + r.id);
  } else if (k === "apply") {
    title = "Apply for " + d.role;
    button = "Submit application";
    extra = { id: d.id };
    fields = (
      <>
        {input("body", "Cover message", 2000, "area", false, "")}
        {input("reel", "Reel URL (optional)", 600, "url", true)}
        <small>The creator receives your email, profile and submission.</small>
      </>
    );
    after = () => toast("Application submitted");
  } else if (space) {
    title = "Create " + k.toLowerCase();
    button = "Create";
    action = "space";
    extra = { kind: k };
    fields = (
      <>
        {input("title", "Name")}
        {input("body", "Description", 2400, "area")}
        {k === "Event" && input("dayofevent", "Event date", 10, "date")}
        {input("link", "Website (optional)", 600, "url", true)}
        <small>Anyone can view this page.</small>
      </>
    );
    after = (r) => go("space/" + r.id);
  } else if (k !== "preview") {
    const edit = k === "editPost",
      share = k === "repost";
    title = edit ? "Edit post" : share ? "Repost" : "Create a post";
    button = edit ? "Save" : "Publish";
    action = edit ? k : "post";
    extra = edit
      ? { id: d.id }
      : share
        ? { original: d.id }
        : { space: d.space };
    fields = (
      <>
        {input(
          "body",
          "Share with the film community",
          4000,
          "area",
          share,
          edit ? d.body : "",
        )}
        {!edit &&
          !share &&
          input(
            "media",
            k === "media" ? "Photo URL" : "Photo URL (optional)",
            600,
            "url",
            k !== "media",
          )}
        {share && <blockquote>{d.body}</blockquote>}
        <small>Posts are public.</small>
      </>
    );
  }
  return (
    <dialog ref={dialog} aria-labelledby="modal" onCancel={close}>
      <div className="row spread">
        <h2 id="modal">{title || "Design preview"}</h2>
        <button aria-label="Close" className="plain" onClick={close}>
          <X />
        </button>
      </div>
      {k === "preview" ? (
        <p>
          Browse the sample feed, jobs and profiles here. Sign-in and changes
          are available in the React and Spring Boot app.
        </p>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            act(
              action,
              { ...Object.fromEntries(new FormData(e.target)), ...extra },
              after,
            );
          }}
        >
          {fields}
          {error && <strong role="alert">{error}</strong>}
          <button disabled={busy}>{busy ? "Working…" : button}</button>
          {auth && (
            <button
              type="button"
              className="text"
              onClick={() => open(signup ? "login" : "register")}
            >
              {signup ? "Already a member? Sign in" : "New here? Join Filmin"}
            </button>
          )}
        </form>
      )}
    </dialog>
  );
}
