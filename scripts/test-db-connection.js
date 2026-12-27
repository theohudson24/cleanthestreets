// node ./scripts/test-db-connection.js
const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

// Prefer .env.local if present, fallback to .env
const envLocalPath = path.resolve(process.cwd(), ".env.local");
const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
} else if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
} else {
  dotenv.config();
}

const { Client } = require("pg");

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

(async function () {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error(
      "DATABASE_URL is not set. Create .env.local with DATABASE_URL or export it to your environment.",
    );
    process.exit(1);
  }

  const maxAttempts = 10;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const client = new Client({ connectionString: databaseUrl });

    try {
      await client.connect();
      await client.query("SELECT 1");
      console.log("Database connection succeeded.");
      await client.end();
      process.exit(0);
    } catch {
      await client.end().catch(() => {});

      if (attempt === maxAttempts) {
        console.error("Database connection failed.");
        console.error(
          "Hints: - Check your DATABASE_URL in .env.local; - Ensure the Docker Postgres container is running (docker compose ps); - Check Postgres logs ('docker compose logs -f db') for authentication errors.",
        );
        process.exit(2);
      }

      console.log(`Database not ready yet (${attempt}/${maxAttempts}).`);
      await wait(2000);
    }
  }
})();
