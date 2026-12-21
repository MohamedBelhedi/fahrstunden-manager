export function downloadFile(content: string, fileName: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // Safari still reads the file shortly after the click.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
