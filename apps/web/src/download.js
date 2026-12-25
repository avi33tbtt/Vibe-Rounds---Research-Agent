// Saves text as a file.
export function downloadText(name, text, type = 'text/markdown') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Saves a JSON value as a file.
export const download = (name, value) => downloadText(name, JSON.stringify(value, null, 2), 'application/json');
