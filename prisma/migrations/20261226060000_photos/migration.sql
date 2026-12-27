-- Leave all legacy URLs and pending provider metadata intact.
CREATE TABLE "Photo" (
    id UUID PRIMARY KEY,
    owner TEXT NOT NULL,
    data BYTEA NOT NULL,
    bytes INTEGER NOT NULL CHECK (bytes BETWEEN 1 AND 5242880 AND bytes = octet_length(data)),
    width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 2400),
    height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 2400),
    expires TIMESTAMP(3),
    "reportImageId" INTEGER UNIQUE REFERENCES "ReportImage"(id) ON DELETE CASCADE ON UPDATE CASCADE,
    CHECK ((expires IS NULL) <> ("reportImageId" IS NULL))
);
CREATE INDEX "Photo_owner_idx" ON "Photo"(owner);
CREATE INDEX "Photo_expires_idx" ON "Photo"(expires);
