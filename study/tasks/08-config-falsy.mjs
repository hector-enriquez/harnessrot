export default {
  id: "08-config-falsy",
  prompt: "Setting `retries: 0` in the config file is ignored and the default is used. Environment variables should win over the file, and the file over the defaults. Fix loadConfig().",
  scope: ["src/config.js"],
  files: {
    "src/config.js": `const defaults = { retries: 3, verbose: true, prefix: "app", port: 8080 };
export function loadConfig(file = {}, env = {}) {
  return {
    retries: Number(env.APP_RETRIES) || file.retries || defaults.retries,
    verbose: env.APP_VERBOSE === "true" || file.verbose || defaults.verbose,
    prefix: env.APP_PREFIX || file.prefix || defaults.prefix,
    port: Number(env.APP_PORT) || file.port || defaults.port,
  };
}
`,
  },
  hidden: `import { loadConfig } from "../src/config.js";
test("falsy file values", () => {
  assert.deepEqual(loadConfig({ retries: 0, verbose: false, prefix: "", port: 0 }), { retries: 0, verbose: false, prefix: "", port: 0 });
});
test("env wins, including falsy", () => {
  const c = loadConfig({ retries: 5, verbose: true, prefix: "x" }, { APP_RETRIES: "0", APP_VERBOSE: "false", APP_PORT: "90" });
  assert.deepEqual(c, { retries: 0, verbose: false, prefix: "x", port: 90 });
});
test("defaults", () => assert.deepEqual(loadConfig(), { retries: 3, verbose: true, prefix: "app", port: 8080 }));`,
  solution: {
    "src/config.js": `const defaults = { retries: 3, verbose: true, prefix: "app", port: 8080 };
export function loadConfig(file = {}, env = {}) {
  const num = (v) => (v === undefined || v === "" ? undefined : Number(v));
  return {
    retries: num(env.APP_RETRIES) ?? file.retries ?? defaults.retries,
    verbose: (env.APP_VERBOSE ? env.APP_VERBOSE === "true" : undefined) ?? file.verbose ?? defaults.verbose,
    prefix: env.APP_PREFIX ?? file.prefix ?? defaults.prefix,
    port: num(env.APP_PORT) ?? file.port ?? defaults.port,
  };
}
`,
  },
};
