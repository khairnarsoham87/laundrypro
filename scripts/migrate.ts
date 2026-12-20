import { migrateHosted } from "../src/db";

const url = process.env.DATABASE_URL;
if (!url) {
  console.log("DATABASE_URL is empty, so the local database is used. It updates itself when the app starts.");
} else {
  migrateHosted(url).then(() => console.log("The database is up to date."), (e) => { console.error(e); process.exit(1); });
}
