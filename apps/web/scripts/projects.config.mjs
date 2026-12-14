import config from "../vite.config.ts";

// Only the separate benchmark build gets synthetic data and counters.
export default {
  ...config,
  build: { ...config.build, outDir: "dist/benchmark" },
  plugins: [...config.plugins, {
    name: "measure-projects",
    enforce: "pre",
    transform(code, id) {
      if (id.endsWith("/data/demo.ts")) return code.replace(/export const demoState = .*;/,
        'import { projectWorkload } from "../test/projectWorkload"; export const demoState = projectWorkload(window.sampleSize);');
      if (id.endsWith("/domain/projectModule.ts")) return code.replace("export function projectProjections(",
        `export function projectProjections(...args) {
          const start = performance.now();
          const result = original(...args);
          window.samples.push(performance.now() - start);
          return result;
        }
        function original(`);
      if (id.endsWith("/hooks/useWorkspaceInfinitePage.ts")) return code.replace("return pageLocalKnowledge(state, query);",
        "{ if (query.resourceFormat === 'book') window.books++; return pageLocalKnowledge(state, query); }");
    }
  }]
};
