import { defineConfig } from 'lint-staged/config';

export default defineConfig({
	'*': 'biome check --staged --write --no-errors-on-unmatched',
});
