export function log(message, meta) {
  if (meta) {
    console.log(`[gateway] ${message}`, meta);
  } else {
    console.log(`[gateway] ${message}`);
  }
}
