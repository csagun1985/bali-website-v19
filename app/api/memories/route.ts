import { getSiteEnv } from "../../platform-env";

const memoriesSchema = `CREATE TABLE IF NOT EXISTS trip_memories (
  id TEXT PRIMARY KEY,
  object_key TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  uploader TEXT NOT NULL,
  delete_token TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
)`;
const likesSchema = `CREATE TABLE IF NOT EXISTS trip_memory_likes (
  memory_id TEXT NOT NULL,
  user_email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (memory_id, user_email)
)`;

function clean(value: unknown, max: number) {
  return typeof value === "string"
    ? value.trim().replace(/\s+/g, " ").slice(0, max)
    : "";
}

function isTeamLeader(pin: string) {
  const configuredPin = getSiteEnv().TEAM_LEADER_PIN || "";
  return Boolean(configuredPin && pin && pin === configuredPin);
}

async function ready() {
  const { DB } = getSiteEnv();
  await DB.prepare(memoriesSchema).run();
  await DB.prepare(likesSchema).run();
  // This keeps databases from earlier Bali Hub versions compatible with v19.
  try {
    await DB.prepare(
      "ALTER TABLE trip_memories ADD COLUMN delete_token TEXT NOT NULL DEFAULT ''",
    ).run();
  } catch {
    // The column already exists.
  }
  return DB;
}

export async function GET(request: Request) {
  const DB = await ready();
  const deleteToken = request.headers.get("x-memory-delete-token") || "";
  const teamLeaderMode = isTeamLeader(
    request.headers.get("x-team-leader-pin") || "",
  );
  const { results } = await DB.prepare(
    "SELECT id, object_key, caption, uploader, delete_token, created_at FROM trip_memories ORDER BY created_at DESC",
  ).all<{
    id: string;
    object_key: string;
    caption: string;
    uploader: string;
    delete_token: string;
    created_at: string;
  }>();
  const { results: likeRows } = await DB.prepare(
    "SELECT memory_id, COUNT(*) AS total FROM trip_memory_likes GROUP BY memory_id",
  ).all<{ memory_id: string; total: number }>();
  const { results: userLikes } = deleteToken
    ? await DB.prepare(
        "SELECT memory_id FROM trip_memory_likes WHERE user_email = ?",
      ).bind(deleteToken).all<{ memory_id: string }>()
    : { results: [] as { memory_id: string }[] };
  const counts = new Map(
    likeRows.map((row) => [row.memory_id, Number(row.total)]),
  );
  const liked = new Set(userLikes.map((row) => row.memory_id));

  return Response.json({
    teamLeaderMode,
    memories: results.map(({ delete_token, ...memory }) => ({
      id: memory.id,
      url: `/api/images/${memory.object_key
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`,
      caption: memory.caption,
      uploader: memory.uploader,
      createdAt: memory.created_at,
      likes: counts.get(memory.id) || 0,
      liked: liked.has(memory.id),
      canDelete:
        teamLeaderMode ||
        Boolean(deleteToken && deleteToken === delete_token),
    })),
  });
}

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get("file");
  const uploader = clean(form.get("uploader"), 60);
  const deleteToken = clean(form.get("deleteToken"), 100);
  if (!(file instanceof File)) {
    return new Response("Photo required", { status: 400 });
  }
  if (!uploader || !deleteToken) {
    return new Response("Please choose your name before uploading.", {
      status: 400,
    });
  }
  if (!file.type.startsWith("image/") || file.size > 20_000_000) {
    return new Response("Please use an image under 20MB.", { status: 400 });
  }

  const { BUCKET } = getSiteEnv();
  const DB = await ready();
  const id = crypto.randomUUID();
  const ext = (file.name.split(".").pop() || "jpg")
    .replace(/[^a-z0-9]/gi, "")
    .toLowerCase();
  const objectKey = `memories/${id}.${ext || "jpg"}`;
  await BUCKET.put(objectKey, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type },
  });
  await DB.prepare(
    "INSERT INTO trip_memories (id, object_key, caption, uploader, delete_token, created_at) VALUES (?, ?, '', ?, ?, ?)",
  )
    .bind(id, objectKey, uploader, deleteToken, new Date().toISOString())
    .run();
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const id = clean(new URL(request.url).searchParams.get("id"), 100);
  const deleteToken = request.headers.get("x-memory-delete-token") || "";
  const teamLeaderPin = request.headers.get("x-team-leader-pin") || "";
  if (!id) return new Response("Photo id required", { status: 400 });

  const { BUCKET } = getSiteEnv();
  const DB = await ready();
  const memory = await DB.prepare(
    "SELECT object_key, delete_token FROM trip_memories WHERE id = ?",
  )
    .bind(id)
    .first<{ object_key: string; delete_token: string }>();
  if (!memory) return new Response("Photo not found", { status: 404 });
  if (
    !isTeamLeader(teamLeaderPin) &&
    (!deleteToken || deleteToken !== memory.delete_token)
  ) {
    return new Response(
      "Enter the Team Leader PIN or use the device that uploaded this photo.",
      { status: 403 },
    );
  }

  await DB.prepare("DELETE FROM trip_memories WHERE id = ?").bind(id).run();
  await DB.prepare("DELETE FROM trip_memory_likes WHERE memory_id = ?")
    .bind(id)
    .run();
  try {
    await BUCKET.delete(memory.object_key);
  } catch {
    // The gallery entry is already removed; object cleanup can be retried.
  }
  return Response.json({ ok: true });
}

export async function PUT(request: Request) {
  const { id, deleteToken } = (await request.json().catch(() => null)) as {
    id?: string;
    deleteToken?: string;
  } | null ?? {};
  const memoryId = clean(id, 100);
  const deviceToken = clean(deleteToken, 100);
  if (!memoryId || !deviceToken) {
    return new Response("Photo and device identity are required", {
      status: 400,
    });
  }

  const DB = await ready();
  const memory = await DB.prepare(
    "SELECT id FROM trip_memories WHERE id = ?",
  )
    .bind(memoryId)
    .first();
  if (!memory) return new Response("Photo not found", { status: 404 });

  const existing = await DB.prepare(
    "SELECT memory_id FROM trip_memory_likes WHERE memory_id = ? AND user_email = ?",
  )
    .bind(memoryId, deviceToken)
    .first();
  if (existing) {
    await DB.prepare(
      "DELETE FROM trip_memory_likes WHERE memory_id = ? AND user_email = ?",
    )
      .bind(memoryId, deviceToken)
      .run();
  } else {
    await DB.prepare(
      "INSERT INTO trip_memory_likes (memory_id, user_email, created_at) VALUES (?, ?, ?)",
    )
      .bind(memoryId, deviceToken, new Date().toISOString())
      .run();
  }
  const count = await DB.prepare(
    "SELECT COUNT(*) AS total FROM trip_memory_likes WHERE memory_id = ?",
  )
    .bind(memoryId)
    .first<{ total: number }>();
  return Response.json({
    id: memoryId,
    likes: Number(count?.total || 0),
    liked: !existing,
  });
}
