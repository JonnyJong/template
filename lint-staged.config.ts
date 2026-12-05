import { defineConfig } from 'lint-staged/config';

export default defineConfig({
	'*': 'biome check --write --no-errors-on-unmatched',
});
