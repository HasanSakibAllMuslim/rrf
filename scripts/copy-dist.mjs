import fs from "node:fs";
import path from "node:path";

const source = path.resolve("dist");

for (const target of [
  "name-finder-backend/dist",
  "private-dashboard-backend/dist"
]) {
  fs.mkdirSync(target, { recursive: true });
  fs.cpSync(source, target, { recursive: true });
  console.log(`Copied dist to ${target}`);
}
