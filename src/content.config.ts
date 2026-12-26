import { defineCollection } from 'astro:content';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';
import { docsVersionsLoader } from 'starlight-versions/loader';

// Astro 5 saves its page store 500 ms after the last page and loses the pages that
// finish while an older save still runs. The loader ends after a quiet save.
const SETTLE_MS = 3000;
const docs = docsLoader();
const settledDocs = {
	...docs,
	load: async (context) => {
		await docs.load(context);
		await new Promise((done) => setTimeout(done, SETTLE_MS));
	},
};

export const collections = {
	docs: defineCollection({ loader: settledDocs, schema: docsSchema() }),
	versions: defineCollection({ loader: docsVersionsLoader() }),
};
