import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const upstream = "43f66c1e5a2f1dba561bc1aec558cb79ebf0045e";
const metadata = JSON.parse(await readFile("package.json", "utf8"));
const versions = JSON.parse(await readFile("versions.json", "utf8"));
assert.equal(metadata.version, "0.0.20-colorhythm.1");
assert.equal(versions.emscripten, "7.0.1");
assert.equal(versions.ffi, "3.8.2");
assert.equal(versions.vips, "8.19.0");
execFileSync("git", ["merge-base", "--is-ancestor", upstream, "HEAD"]);

const files = {};
for (const name of [
    "LICENSE", "THIRD-PARTY-NOTICES.md", "lib/vips-es6.js", "lib/vips-heif.wasm",
    "lib/vips-jxl.wasm", "lib/vips-node.js", "lib/vips-node.mjs", "lib/vips-resvg.wasm",
    "lib/vips.d.ts", "lib/vips.js", "lib/vips.wasm", "versions.json",
]) {
    const payload = await readFile(name);
    files[name] = {
        sha256: createHash("sha256").update(payload).digest("hex"),
        size: payload.length,
    };
}
const manifest = {
    files,
    package: { name: metadata.name, version: metadata.version },
    schemaVersion: 2,
    source: {
        colorhythmCandidate: {
            allocator: "mimalloc",
            browserDiscThresholdBytes: 2147483648,
            buildCommit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
            dynamicExecution: false,
            initialMemoryBytes: 268435456,
            maximumMemoryBytes: 4294967296,
            previous4GiBCommit: "8c5ade703d307450428b8eb0518f56a23dba476c",
        },
        upstream: { commit: upstream, name: "wasm-vips", version: "0.0.20" },
    },
};
await writeFile("integrity.json", JSON.stringify(manifest, null, 4) + "\n");
