const response = await fetch(new URL("./control-manifest.json", import.meta.url));
if (!response.ok) throw new Error(`Could not load KUI control contract (${response.status}).`);

export const controlManifest = await response.json();
if (controlManifest.schemaVersion !== 1) throw new Error("Unsupported KUI control contract version.");
