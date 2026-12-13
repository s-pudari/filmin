import { getStore } from "@netlify/blobs";
import { handle } from "../../service/api.mjs";

export const config = { path: "/api/*" };

export default async (request, context) => {
  const name =
    context.deploy.context === "production"
      ? "filmin-live"
      : "filmin-test-" + (context.deploy?.id || "local");
  return handle(request, getStore({ name, consistency: "strong" }), context.ip);
};
