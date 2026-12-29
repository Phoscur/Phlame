/**
 * VITE_SANDBOX=on says that a deployment offers the sandbox: the time slider (ADR 0020) and a rich start.
 * Anything else means no, for the dev server too. The server started by tsx has no `import.meta.env`
 * and reads its process instead.
 */
export const sandboxIsOffered = () => (import.meta.env ?? process.env).VITE_SANDBOX === 'on';
