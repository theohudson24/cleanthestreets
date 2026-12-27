# Local sync ledger

PostgreSQL 15.15, database cts_map, full reconciliation on December 26, 2026 UTC. Times are UTC. Verified by querying Source, SyncRun and Report. Active count at this checkpoint was 4,044 out of 35,353 records. No synthetic reports are present in this database. This describes a local import, not production coverage.

|Key|Publisher update|Latest accepted request or detection|Last success|Stored|
|---|---|---|---|---:|
|austin|Dec 25 13:55:11|Dec 23 23:47:55|Dec 26 04:42:16|982|
|chi|Dec 26 04:19:36|Dec 26 01:00:23|Dec 26 04:42:23|7458|
|la|Dec 26 04:40:01|Dec 26 04:09:56|Dec 26 04:42:59|11205|
|nyc|Dec 26 02:33:08|Dec 25 05:59:06|Dec 26 04:42:48|9764|
|sd|Dec 25 07:08:39|Dec 25 06:15:02|Dec 26 04:43:13|3946|
|sea|Dec 24 14:53:56|Dec 23 00:00:00|Dec 26 04:42:14|1054|
|sf|Dec 25 11:21:54|Dec 25 06:04:44|Dec 26 04:42:15|805|
|waymo|Dec 26 04:04:13|Dec 22 23:40:25|Dec 26 04:42:17|139|

See [source register](SOURCES.md) for eligibility, field mapping and administrative outcomes. Refresh local results using npm run health and the following read-only query.

```sql
SELECT s.key,s.published,s.success,r.stats,r.error,
       (SELECT count(*) FROM "Report" WHERE "sourceKey"=s.key) AS records
FROM "Source" s
LEFT JOIN LATERAL (
  SELECT stats,error FROM "SyncRun" WHERE "sourceKey"=s.key
  ORDER BY id DESC LIMIT 1
) r ON true ORDER BY 1;
```
