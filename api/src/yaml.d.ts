// openapi.yaml is bundled as plain text (wrangler "Text" rule, and a small Vitest plugin in tests).
declare module '*.yaml' {
  const text: string
  export default text
}
