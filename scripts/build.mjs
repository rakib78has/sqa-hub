import { build } from 'vite';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const isWatch = process.argv.includes('--watch');

const scriptEntries = [
  {
    name: 'background',
    entry: resolve(rootDir, 'src/background/index.ts'),
    fileName: 'background.js',
    format: 'es'
  },
  {
    name: 'content',
    entry: resolve(rootDir, 'src/content/index.ts'),
    fileName: 'content.js',
    format: 'iife'
  },
  {
    name: 'mainWorldInterceptor',
    entry: resolve(rootDir, 'src/content/mainWorldInterceptor.ts'),
    fileName: 'main-world-interceptor.js',
    format: 'iife'
  }
];

function buildScriptConfig(script) {
  return {
    configFile: false,
    root: rootDir,
    publicDir: false,
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      lib: {
        entry: script.entry,
        name: script.name,
        formats: [script.format],
        fileName: () => script.fileName
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true
        }
      },
      watch: isWatch ? {} : null
    }
  };
}

async function runBuild() {
  await build({
    configFile: resolve(rootDir, 'vite.config.ts'),
    build: {
      watch: isWatch ? {} : null
    }
  });

  if (isWatch) {
    await Promise.all(scriptEntries.map((script) => build(buildScriptConfig(script))));
  } else {
    for (const script of scriptEntries) {
      await build(buildScriptConfig(script));
    }
  }
}

runBuild().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
