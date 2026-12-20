/** Fills an empty database with sample data. Stop the app first when you use the local database. */
import { getDb } from "../src/db";
import { fillDemo } from "../src/server/demo";

getDb().then(fillDemo).then(() => { console.log("Sample data is ready. Start the app with DEMO_MODE=1 to open it."); process.exit(0); }, (e) => { console.error(e.message ?? e); process.exit(1); });
