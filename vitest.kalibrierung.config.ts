// Vergleichslauf mehrerer Einstellungen (Plausibilitätsprüfung): npm run kalibrierung
import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { environment: 'node', include: ['scripts/**/*.test.ts'], testTimeout: 600000 } });
