CREATE TABLE IF NOT EXISTS chats (
  chat INTEGER PRIMARY KEY,
  team INTEGER NOT NULL DEFAULT 0,  -- 1: guruh chati
  grp TEXT NOT NULL,
  hash TEXT NOT NULL DEFAULT '',    -- oxirgi xabar qilingan jadval nusxasi
  remind INTEGER NOT NULL DEFAULT 1,
  digest INTEGER NOT NULL DEFAULT 0,
  dates INTEGER NOT NULL DEFAULT 1,
  pause TEXT NOT NULL DEFAULT '',
  last_r TEXT NOT NULL DEFAULT '',
  last_d TEXT NOT NULL DEFAULT '',
  last_m TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS chats_grp ON chats (grp);
