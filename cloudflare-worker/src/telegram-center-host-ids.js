// The public number and the photo address of a commentator. The number of the Telegram account never goes to the screen: the API gives a
// random public_id (host_settings, migration 0070) and the photo is served by it (telegram-center-v52-hosts.js).
export const PHOTO_PATH = "/api/telegram-center-v52/hosts";

const read = async (db) => (await db.prepare("SELECT h.telegram_user_id id,s.public_id pid FROM app_hosts h LEFT JOIN host_settings s ON s.telegram_user_id=h.telegram_user_id WHERE h.active=1;").all()).results || [];

// Map(telegram id → public id) of the active commentators; a new one gets the number here
export async function hostPublicIds(db) {
  let rows = await read(db);
  if (rows.some((r) => !r.pid)) {
    await db.prepare(`INSERT INTO host_settings(telegram_user_id,public_id)
      SELECT h.telegram_user_id,lower(hex(randomblob(8))) FROM app_hosts h WHERE h.active=1 ON CONFLICT(telegram_user_id) DO NOTHING;`).run();
    rows = await read(db);
  }
  return new Map(rows.map((r) => [Number(r.id), r.pid]));
}

// Map(telegram id → address of the photo) for those who have one: the photo of the profile, else the one of Telegram
export async function hostPhotoUrls(db, ids) {
  const out = new Map(), list = [...ids.keys()];
  for (let i = 0; i < list.length; i += 90) {
    const part = list.slice(i, i + 90), marks = part.map(() => "?").join(",");
    const ask = (sql) => db.prepare(sql).bind(...part).all().then((r) => r.results || []).catch(() => []);
    const [own, tg] = await Promise.all([
      ask(`SELECT telegram_user_id id,updated_at v FROM app_user_profiles WHERE telegram_user_id IN (${marks}) AND COALESCE(avatar_base64,'')<>'';`),
      ask(`SELECT telegram_user_id id,changed_at v FROM app_user_tg_photos WHERE telegram_user_id IN (${marks}) AND COALESCE(photo_base64,'')<>'';`),
    ]);
    for (const r of [...tg, ...own]) out.set(Number(r.id), `${PHOTO_PATH}/${ids.get(Number(r.id))}/photo?v=${String(r.v || "").replace(/\D/g, "")}`);
  }
  return out;
}

// {mime, base64} | null
export async function hostPhoto(db, id) {
  const own = await db.prepare("SELECT avatar_mime mime,avatar_base64 data FROM app_user_profiles WHERE telegram_user_id=? AND COALESCE(avatar_base64,'')<>'' LIMIT 1;").bind(id).first();
  return own || (await db.prepare("SELECT photo_mime mime,photo_base64 data FROM app_user_tg_photos WHERE telegram_user_id=? AND COALESCE(photo_base64,'')<>'' LIMIT 1;").bind(id).first()) || null;
}
