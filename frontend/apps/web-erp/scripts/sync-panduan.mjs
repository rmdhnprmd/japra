#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const appRoot = path.resolve(__dirname, "..");
const idSourceDir = path.resolve(appRoot, "../../../docs/panduan");
const idTargetDir = path.resolve(appRoot, "src/content/panduan");
const enSourceDir = path.join(idSourceDir, "en");
const enTargetDir = path.join(idTargetDir, "en");

function syncDirectory(sourceDir, targetDir, label) {
  if (!fs.existsSync(sourceDir)) {
    if (fs.existsSync(targetDir)) {
      const existing = fs
        .readdirSync(targetDir)
        .filter((file) => file.endsWith(".md"));
      console.log(
        `[sync-panduan:${label}] Source ${sourceDir} not found; keeping ${existing.length} tracked files in ${path.relative(appRoot, targetDir)}.`
      );
      return;
    }
    throw new Error(
      `[sync-panduan:${label}] Neither source (${sourceDir}) nor target (${targetDir}) exists.`
    );
  }

  fs.mkdirSync(targetDir, { recursive: true });

  const sourceFiles = fs
    .readdirSync(sourceDir)
    .filter((file) => file.endsWith(".md"))
    .sort();

  const sourceSet = new Set(sourceFiles);

  // Remove stale markdown files no longer present in source directory
  for (const existingFile of fs.readdirSync(targetDir)) {
    if (existingFile.endsWith(".md") && !sourceSet.has(existingFile)) {
      fs.unlinkSync(path.join(targetDir, existingFile));
    }
  }

  let copiedCount = 0;
  for (const file of sourceFiles) {
    const srcPath = path.join(sourceDir, file);
    const dstPath = path.join(targetDir, file);
    const content = fs.readFileSync(srcPath, "utf8");
    const prev = fs.existsSync(dstPath) ? fs.readFileSync(dstPath, "utf8") : null;
    if (prev !== content) {
      fs.writeFileSync(dstPath, content, "utf8");
      copiedCount += 1;
    }
  }

  console.log(
    `[sync-panduan:${label}] Verified ${sourceFiles.length} markdown guides (${copiedCount} updated) -> ${path.relative(appRoot, targetDir)}.`
  );
}

function main() {
  syncDirectory(idSourceDir, idTargetDir, "id");
  syncDirectory(enSourceDir, enTargetDir, "en");
}

main();
