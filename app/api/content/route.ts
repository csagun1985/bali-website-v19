import { getSiteEnv } from "../../platform-env";
import { recoveredTripContent } from "../../recovered-trip-content";

const schema = `CREATE TABLE IF NOT EXISTS site_content (id INTEGER PRIMARY KEY CHECK (id = 1), content TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL)`;

function isCompleteTripContent(value: unknown) {
  if (!value || typeof value !== "object") return false;
  const content = value as {
    accommodation?: string;
    itinerary?: unknown[];
    groups?: { leader?: string }[];
  };
  const leaders = new Set(
    Array.isArray(content.groups)
      ? content.groups.map((group) => String(group.leader || "").trim())
      : [],
  );
  return (
    Array.isArray(content.itinerary) &&
    content.itinerary.length >= 6 &&
    leaders.has("Carl") &&
    leaders.has("Cath") &&
    !String(content.accommodation || "").toLowerCase().includes("coming soon")
  );
}

export async function GET() {
  const { DB } = getSiteEnv();
  await DB.prepare(schema).run();
  const row = await DB.prepare(
    "SELECT content FROM site_content WHERE id = 1",
  ).first<{ content: string }>();

  let content: unknown = null;
  try {
    content = row ? JSON.parse(row.content) : null;
  } catch {
    content = null;
  }

  if (!isCompleteTripContent(content)) {
    content = recoveredTripContent;
    await DB.prepare(
      `INSERT INTO site_content (id, content, updated_by, updated_at)
       VALUES (1, ?, 'v19 bundled content', ?)
       ON CONFLICT(id) DO UPDATE SET
         content = excluded.content,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`,
    )
      .bind(JSON.stringify(content), new Date().toISOString())
      .run();
  }

  return Response.json({ content });
}
