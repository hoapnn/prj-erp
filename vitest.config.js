// Unit tests for the pure business rules (money, tax, stock, schedules). Kept apart from vite.config.js, whose
// build modes (single file, shared, module) don't apply to tests.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.js'],
    environment: 'node',
  },
});
