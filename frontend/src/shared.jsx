import React, { useContext, createContext } from "react";
import { UserRound, Check, Plus, MapPin, ArrowRight } from "lucide-react";

export const Context = createContext(null);
export const useFilm = () => useContext(Context);
export const go = (path) => {
  location.hash = path;
};
export const date = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const time = (t) => {
  const n = Math.max(0, (Date.now() - t) / 60000);
  return n < 1
    ? "Just now"
    : n < 60
      ? Math.floor(n) + "m"
      : n < 1440
        ? Math.floor(n / 60) + "h"
        : Math.floor(n / 1440) + "d";
};
export function Avatar({ p, size = 42 }) {
  const style = { width: size, height: size };
  return p?.photo >= 0 ? (
    <img
      alt=""
      className="avatar"
      src={"/p" + p.photo + ".webp"}
      style={style}
    />
  ) : (
    <span style={style} className="avatar">
      {p?.name
        ?.split(" ")
        .map((x) => x[0])
        .join("")
        .slice(0, 2)
        .toUpperCase() || <UserRound />}
    </span>
  );
}
export function Who({ p, info, children }) {
  return (
    <div className="row who">
      <a className="row flex" href={"#person/" + p.id}>
        <Avatar p={p} />
        <div>
          <strong>{p.name}</strong>
          <small>{info || p.role}</small>
        </div>
      </a>
      {children}
    </div>
  );
}
export function Follow({ p, compact = false }) {
  const { me, has, act } = useFilm();
  if (me?.id === p.id) return null;
  const on = has("follow", p.id);
  return (
    <button
      className={compact ? "round outline" : "text"}
      aria-label={(on ? "Unfollow " : "Follow ") + p.name}
      onClick={() => act("follow", { id: p.id })}
    >
      {on ? <Check /> : <Plus />}
      {!compact && (on ? "Following" : "Follow")}
    </button>
  );
}
export function Empty({ children }) {
  return <div className="box empty">{children}</div>;
}
export function Tile({ title, children, action }) {
  return (
    <section className="box">
      <div className="row spread heading">
        <h3>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}
export function Tabs({ items, value, set }) {
  return (
    <div className="row tabs">
      {items.map((t) => (
        <button
          key={t}
          className={value === t ? "active" : ""}
          onClick={() => set(t)}
        >
          {t}
        </button>
      ))}
    </div>
  );
}
export function Copy({ value }) {
  return <p className="lines">{value}</p>;
}
export function More({ path, children }) {
  return (
    <a className="row more" href={"#" + path}>
      {children} <ArrowRight />
    </a>
  );
}
export const jobTypes = [
  "Feature Film",
  "Web Series",
  "Short Film",
  "Commercial",
  "Music Video",
  "Documentary",
  "Other",
];
