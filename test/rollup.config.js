import build from '../rollup.config.js'

// The plugin as in the real build, except for Obsidian and the two packages that need a browser window.
const replaced = {
  obsidian: '../../test/stubs/obsidian.mjs',
  'timeline-arrows': '../../test/stubs/timeline-arrows.mjs',
  'vis-timeline/esnext': '../../test/stubs/vis-timeline.mjs',
}

export default {
  ...build,
  input: { constants: './src/constants.ts', main: './src/main.ts', utils: './src/utils/index.ts' },
  output: {
    dir: './build/test/',
    format: 'es',
    entryFileNames: '[name].mjs',
    chunkFileNames: 'shared-[name].mjs',
    paths: replaced
  },
  external: Object.keys( replaced ),
}
