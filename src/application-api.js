export async function request(path, options) {
  const response = await fetch(path, options);
  if (response.status === 304) return undefined;
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? `KUI request failed (${response.status}).`);
  return result;
}

export async function jsonValue(value) {
  if (value instanceof File) {
    const bytes = new Uint8Array(await value.arrayBuffer());
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 8192) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
    }
    return { name: value.name, type: value.type, size: value.size, contentBase64: btoa(binary) };
  }
  if (Array.isArray(value)) return Promise.all(value.map(jsonValue));
  if (value && typeof value === "object") {
    return Object.fromEntries(await Promise.all(
      Object.entries(value).map(async ([key, item]) => [key, await jsonValue(item)])
    ));
  }
  return value;
}

