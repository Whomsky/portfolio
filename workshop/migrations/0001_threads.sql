-- No message text, profile names, transcripts or interaction credentials.
CREATE TABLE threads (
  id TEXT PRIMARY KEY NOT NULL,
  visitor TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('pending', 'open', 'closed')),
  created INTEGER NOT NULL
);
CREATE UNIQUE INDEX one_open ON threads(visitor) WHERE state <> 'closed';
CREATE INDEX recent ON threads(visitor, created);
CREATE TABLE panel (slot INTEGER PRIMARY KEY CHECK(slot = 1), message TEXT NOT NULL);
