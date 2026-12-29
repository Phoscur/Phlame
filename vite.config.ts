import { defineConfig, type Plugin } from 'vite-plus';
import tailwindcss from '@tailwindcss/vite';
import devServer from '@hono/vite-dev-server';
import { transform } from 'esbuild';
import path from 'node:path';

// Vite 8 / Vitest 4 transpile with Oxc, which deliberately does not (yet) transform the
// standard (2023-05) decorators @joist/di relies on — deferred until the spec stabilizes
// (https://github.com/oxc-project/oxc/issues/9170); it leaves `@decorator` in the output.
// esbuild does transform them (at a target below esnext) and ships with the toolchain
// anyway (tsx bundles it), so we pre-transform with esbuild — but ONLY files that
// actually contain decorator syntax. Everything else stays on the fast Oxc default path.
// Delete this plugin (and the explicit esbuild dep) once oxc lands ecma decorators.
const DECORATOR_SYNTAX = /(^|\n)\s*@[A-Za-z_$]/; // line-leading @identifier (not jsdoc/emails)
function esbuildDecorators(): Plugin {
  return {
    name: 'esbuild-standard-decorators',
    enforce: 'pre',
    async transform(code, id) {
      const [file] = id.split('?');
      if (!/\.tsx?$/.test(file) || file.includes('/node_modules/')) return null;
      if (!DECORATOR_SYNTAX.test(code)) return null; // leave it to Oxc
      const result = await transform(code, {
        loader: file.endsWith('.tsx') ? 'tsx' : 'ts',
        target: 'es2022',
        jsx: 'automatic',
        jsxImportSource: 'hono/jsx',
        sourcemap: true,
        sourcefile: id,
      });
      return { code: result.code, map: result.map };
    },
  };
}

/**
 * A cached page can name scripts that the last deploy has replaced. No script can report that,
 * so the page itself holds the hint, and the game takes it away once it is there.
 */
const startingHint = `<style>
      @keyframes late { from { visibility: hidden } }
      #starting { animation: late 3s step-end; padding: 1rem }
    </style>
    <p id="starting">Phlame has not started. A new version may just have come out: reload the page.</p>`;

/**
 * `--mode static` builds the game that plays without a server (ADR 0010): src/app/main.ts
 * reads the mode, this plugin gives it a folder of its own, fills the page's title in and
 * builds the component catalog beside it.
 */
function staticGame(): Plugin {
  return {
    name: 'static-game',
    apply: (_config, { mode }) => mode === 'static',
    config: () => ({
      appType: 'mpa', // `preview` answers 404 for a missing file instead of the game's page
      build: {
        outDir: path.resolve('dist/static'),
        rolldownOptions: {
          input: [path.resolve('src/app/index.html'), path.resolve('src/app/catalog.html')],
        },
      },
    }),
    transformIndexHtml: (html) =>
      html
        .replace('<!-- inject title here -->', 'Phlame')
        .replace('<!--inject app-root here -->', startingHint),
  };
}

const browsersWithLightDark = ['chrome123', 'firefox120', 'safari17.5'];

export default defineConfig({
  fmt: {
    printWidth: 100,
    singleQuote: true,
    semi: true,
    trailingComma: 'all',
    sortPackageJson: false,
    ignorePatterns: [
      '/dist',
      '/coverage',
      '/playwright-report',
      '/test-results',
      '/screenshots',
      '/data',
      'package-lock.json',
    ],
  },
  root: 'src/app',
  publicDir: path.resolve('public'),
  // the catalog container mounts src read-only and points the cache elsewhere (compose.catalog.yml)
  cacheDir: process.env.PHLAME_VITE_CACHE ?? './node_modules/.vite/.',

  // Resolve the pure engine library from source (was vite-tsconfig-paths).
  resolve: {
    alias: {
      '@phlame/engine': path.resolve('engine/src/index.ts'),
    },
  },

  // the scan for dependencies sees the development runtime of the JSX only, so the first page
  // that asked for this one was loaded again while it was used
  optimizeDeps: { include: ['hono/jsx/jsx-runtime'] },

  server: {
    port: 4200,
    host: 'localhost', // the containerized runner overrides via `--host 0.0.0.0` (compose.test.yml)
    // 'phlame' is the compose service name the playwright runner targets (not 'app' —
    // the .app TLD is HSTS-preloaded, Chromium would force https).
    allowedHosts: ['phlame'],
    watch: {
      ignored: [path.resolve('playwright-report') + '/**', '.vscode/**', '.github/**'],
    },
  },

  preview: {
    // useful for the static build only (`npm run preview:static`): no hono server here
    port: 4300,
    host: 'localhost',
  },

  plugins: [
    esbuildDecorators(),
    staticGame(),
    tailwindcss({ optimize: false }),
    devServer({
      entry: path.resolve('src/server.ts'),
      exclude: [
        /.*\.tsx?($|\?)/,
        /.*\.(s?css|less)($|\?)/,
        /.*\.(svg|png|woff2)($|\?)/,
        /.*\.json\?import/,
        /^\/@.+$/,
        /^\/favicon\.ico$/,
        /^\/catalog\.html$/,
        /^\/(public|assets|static)\/.+/,
        /^\/node_modules\/.*/,
        /^\/playwright-report\/.*/,
        /^\/data\/.*/,
        /^\/\.vscode\/.*/,
        /^\/\.github\/.*/,
      ],
      injectClientScript: true,
    }),
  ],

  build: {
    outDir: path.resolve('dist/phlame'),
    emptyOutDir: true,
    target: 'es2022',
    cssTarget: browsersWithLightDark,
    reportCompressedSize: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },

  test: {
    globals: true,
    environment: 'jsdom',
    css: { include: /styles\.css/ }, // the catalog reads its colour tokens from it
    // scan src + tools (vite root is src/app, which would miss e.g. src/actions.spec.ts);
    // the engine library keeps its own node-environment suite in engine/
    dir: path.resolve('.'),
    include: [
      'src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',
      'tools/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',
    ],

    reporters: ['default'],
    coverage: {
      reportsDirectory: './coverage/phlame',
      provider: 'v8',
    },
  },
});
