import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const copies = [
  [resolve("public"), resolve(".next/standalone/public")],
  [resolve(".next/static"), resolve(".next/standalone/.next/static")],
];

for (const [source, destination] of copies) {
  if (!existsSync(source)) continue;
  mkdirSync(dirname(destination), { recursive: true });
  cpSync(source, destination, { recursive: true, force: true });
}
