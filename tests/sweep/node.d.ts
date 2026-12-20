// Minimale Typen für die Prüfskripte (ohne @types/node)
declare const process: { env: Record<string, string | undefined> };
declare module 'node:fs' { export function writeFileSync(p: string, d: string): void; }
