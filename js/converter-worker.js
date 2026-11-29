import { Schematic } from "../assets/vendor/nucleation-0.14.1/index.bundle.mjs";

self.addEventListener("message", ({ data }) => {
  try {
    // An empty limits string selects Nucleation's conservative decoding limits.
    const source = Schematic.fromDataBounded(new Uint8Array(data), "");
    const result = source.toLitematicBytes();
    const bytes = new Uint8Array(result.len());
    if (!bytes.length || result.copyInto(0, bytes) !== bytes.length) {
      throw new Error("Incomplete Litematica output");
    }
    self.postMessage({ bytes: bytes.buffer }, [bytes.buffer]);
  } catch {
    self.postMessage({ error: true });
  }
}, { once: true });

self.postMessage({ ready: true });
