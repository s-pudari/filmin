import React, { useState } from "react";
import {
  Image,
  Clapperboard,
  CalendarDays,
  ThumbsUp,
  MessageCircle,
  Repeat2,
  Send,
  Bookmark,
  Globe2,
  Link2,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  useFilm,
  Who,
  Avatar,
  Follow,
  time,
  Copy,
  Empty,
  More,
} from "./shared";

export function Composer({ space }) {
  const { open, me } = useFilm();
  return (
    <section className="box compose">
      <div className="row">
        <Avatar p={me} size={44} />
        <button className="prompt flex" onClick={() => open("post", { space })}>
          Share an update…
        </button>
      </div>
      <div className="row spread">
        <button onClick={() => open("media", { space })}>
          <Image />
          Photo
        </button>
        <button onClick={() => open("job")}>
          <Clapperboard />
          Casting call
        </button>
        <button onClick={() => open("Event")}>
          <CalendarDays />
          Event
        </button>
      </div>
    </section>
  );
}
export function Feed({ saved = false }) {
  const { db, me, has } = useFilm(),
    [filter, set] = useState("Latest"),
    [limit, more] = useState(8);
  const rows = db.posts.filter((p) =>
    saved
      ? has("bookmark", p.id)
      : filter === "Latest" ||
        has("follow", p.author) ||
        p.author === me?.id ||
        has("join", p.spaceid),
  );
  return (
    <>
      <div className="row divider">
        <strong>{saved ? "Saved posts" : "Your feed"}</strong>
        <hr />
        {!saved && (
          <select
            aria-label="Feed order"
            value={filter}
            onChange={(e) => set(e.target.value)}
          >
            <option>Latest</option>
            <option>Following</option>
          </select>
        )}
      </div>
      {!rows.length && (
        <Empty>
          {saved
            ? "Bookmark posts to read them here."
            : "Follow people or start the conversation."}
        </Empty>
      )}
      {rows.slice(0, limit).map((p) => (
        <Post key={p.id} post={p} />
      ))}
      {rows.length > limit && (
        <button onClick={() => more(limit + 8)}>Load more</button>
      )}
    </>
  );
}
export function Post({ post: p, expand = false }) {
  const { db, person, has, count, act, open, me, toast } = useFilm();
  const [show, set] = useState(expand);
  const [broken, fail] = useState(false);
  if (!p) return <Empty>Post unavailable.</Empty>;
  const author = person(p.author),
    comments = db.comments.filter((c) => c.postid === p.id);
  const original = db.posts.find((o) => o.id === p.original),
    space = db.spaces.find((s) => s.id === p.spaceid);
  const toggle = (k) => act(k, { id: p.id });
  return (
    <article className="box post">
      <Who
        p={author}
        info={
          <>
            {author.role} · {time(p.created)} <Globe2 size={12} />
          </>
        }
      >
        {me?.id === p.author ? (
          <>
            <button
              className="plain"
              aria-label="Edit post"
              onClick={() => open("editPost", p)}
            >
              <Pencil />
            </button>
            <button
              className="plain"
              aria-label="Delete post"
              onClick={() =>
                confirm("Delete this post and its comments?") &&
                toggle("deletePost")
              }
            >
              <Trash2 />
            </button>
          </>
        ) : (
          <Follow p={author} />
        )}
        <button
          className="plain"
          aria-label="Bookmark post"
          aria-pressed={has("bookmark", p.id)}
          onClick={() => toggle("bookmark")}
        >
          <Bookmark />
        </button>
      </Who>
      {space && <More path={"space/" + space.id}>{space.title}</More>}
      <Copy value={p.body} />
      {p.media &&
        (broken ? (
          <a href={p.media} className="text" rel="noreferrer" target="_blank">
            Open image
          </a>
        ) : (
          <img
            src={p.media}
            referrerPolicy="no-referrer"
            loading="lazy"
            className="postphoto"
            alt={"Photo by " + author.name}
            onError={() => fail(true)}
          />
        ))}
      {original && (
        <a className="box quote" href={"#post/" + original.id}>
          <strong>{person(original.author).name}</strong>
          <Copy value={original.body || "View original"} />
        </a>
      )}
      <div className="row spread reactions">
        <button aria-pressed={has("like", p.id)} onClick={() => toggle("like")}>
          <ThumbsUp />
          Like {count("like", p.id) || ""}
        </button>
        <button onClick={() => set(!show)}>
          <MessageCircle />
          Comment {comments.length || ""}
        </button>
        <button onClick={() => open("repost", p)}>
          <Repeat2 />
          Repost
        </button>
        <button
          onClick={async () => {
            const url = location.origin + location.pathname + "#post/" + p.id;
            try {
              await navigator.clipboard.writeText(url);
              toast("Post link copied");
            } catch {
              prompt("Copy link", url);
            }
          }}
        >
          <Link2 />
          Share
        </button>
      </div>
      {show && (
        <div className="stack">
          {comments.map((c) => (
            <div className="comment" key={c.id}>
              <a href={"#person/" + c.author}>
                <strong>{person(c.author).name}</strong>
              </a>{" "}
              · {time(c.created)}
              <Copy value={c.body} />
            </div>
          ))}
          <form
            className="row"
            onSubmit={async (e) => {
              e.preventDefault();
              let form = e.currentTarget;
              if (
                await act("comment", {
                  id: p.id,
                  body: form.elements.body.value,
                })
              )
                form.reset();
            }}
          >
            <input
              className="flex"
              placeholder="Write a comment"
              aria-label="Comment"
              name="body"
              required
              maxLength={1000}
            />
            <button aria-label="Send comment">
              <Send />
            </button>
          </form>
        </div>
      )}
    </article>
  );
}
