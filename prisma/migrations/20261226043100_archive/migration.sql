-- Preserve ambiguous and out-of-scope entries as history until manually reviewed.
UPDATE "Report" SET "originalCategory"="issueType"::text
WHERE "issueType" IN ('damaged_road','other','debris','signage');
UPDATE "Report" SET "issueType"=CASE lower(trim(description))
 WHEN 'pothole' THEN 'pothole'::"IssueType"
 WHEN 'cracked pavement' THEN 'cracked_pavement'::"IssueType"
 WHEN 'uneven surface' THEN 'uneven_surface'::"IssueType"
 WHEN 'failed repair' THEN 'failed_repair'::"IssueType"
 ELSE "issueType" END
WHERE "issueType" IN ('damaged_road','other');
ALTER TABLE "Report" ADD CONSTRAINT source_identity CHECK
 (("sourceKey" IS NULL AND "externalId" IS NULL) OR ("sourceKey" IS NOT NULL AND "externalId" IS NOT NULL AND "userId" IS NULL));
