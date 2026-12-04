import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const factory = require(resolve(process.argv[2], "lib/vips-node.js"));
const runtime = await factory();
const allocations = [];
const image = runtime.Image.newFromMemory(new Uint16Array([123, 456]), 2, 1, 1, "ushort");
const expectedInt = [-123456, 0, 123456];
const expectedDouble = [-31.75, 0, 255.5];
function verifyVectors() {
    image.setArrayInt("integer-values", expectedInt);
    image.setArrayDouble("double-values", expectedDouble);
    assert.deepEqual(image.getArrayInt("integer-values"), expectedInt);
    assert.deepEqual(image.getArrayDouble("double-values"), expectedDouble);
}

try {
    verifyVectors();
    // Sparse ordinary allocations exercise growth with a small resident working set.
    // The final allocation crosses the signed-address boundary in wasm32.
    for (let index = 0; index < 3; index += 1) {
        const pointer = runtime.___libc_malloc(768 * 1024 * 1024) >>> 0;
        assert.notEqual(pointer, 0);
        allocations.push(pointer);
    }
    assert.ok(allocations.some(address => address + 768 * 1024 * 1024 > 2 ** 31));
    verifyVectors();
    assert.deepEqual(image.writeToMemory(), new Uint16Array([123, 456]));

    // Exercise a real GObject signal through libffi after the heap grows.
    const encoded = image.writeToBuffer(".tif", { compression: "none" });
    const source = new runtime.SourceCustom();
    let offset = 0;
    source.onRead = length => {
        const bytes = encoded.subarray(offset, offset + length);
        offset += bytes.length;
        return bytes;
    };
    source.onSeek = (distance, whence) => {
        const base = [0, offset, encoded.byteLength][whence];
        if (base === undefined || base + distance < 0) {
            return -1;
        }
        offset = base + distance;
        return offset;
    };
    const decoded = runtime.Image.newFromSource(source);
    try {
        assert.deepEqual(decoded.writeToMemory(), new Uint16Array([123, 456]));
    } finally {
        decoded.delete();
        source.delete();
    }
    console.log(JSON.stringify({ allocations, passed: true }));
} finally {
    image.delete();
    for (const address of allocations.reverse()) {
        runtime.___libc_free(address);
    }
    runtime.shutdown();
}
