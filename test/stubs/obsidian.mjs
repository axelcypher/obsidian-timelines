// Stand-in for the parts of Obsidian the plugin uses. The app keeps the notes in memory and writes nowhere else.

String.prototype.contains = String.prototype.includes // Obsidian adds this to every string

export class TFile {
  constructor( path ) {
    this.path = path
    this.name = path.split( '/' ).pop()
    this.basename = this.name.replace( /\.[^.]*$/, '' )
  }
}

/** The messages shown in the corner of the window. */
export const notices = []
export class Notice {
  constructor( message ) {
    notices.push( message )
  }
}

export const normalizePath = ( path ) => {
  return path.replace( /[\\/]+/g, '/' ).replace( /^\/|\/$/g, '' ).replace( /\u00a0/g, ' ' ).normalize( 'NFC' ) || '/'
}

/** Properties in braces, or one key per line with whatever is indented below it. The values are not needed. */
export const parseYaml = ( yaml ) => {
  if ( yaml.trim().startsWith( '{' )) return JSON.parse( yaml )
  const lines = yaml.split( '\n' ).filter(( line ) => {
    return line.trim() && !/^(\s|#|- )/.test( line )
  })
  if ( !lines.length ) return null
  return Object.fromEntries( lines.map(( line ) => {
    const [, key, value] = /^"?([\w -]+)"?:(?:\s+(.*))?$/.exec( line ) ?? []
    if ( !key ) throw new Error( `Cannot be read: ${line}` )
    return [key, value]
  }))
}

/** The tags of a note with their "#": first those of its properties, as list or as text, then those in the text. */
export const getAllTags = ({ frontmatter = {}, tags = [] }) => {
  const properties = Object.entries( frontmatter ).filter(( [key] ) => {
    return /^tags?$/i.test( key )
  }).flatMap(( [, value] ) => {
    return typeof value === 'string' ? value.split( /[,\s]+/ ) : value ?? []
  }).filter(( tag ) => {
    return tag !== null && tag !== ''
  }).map(( tag ) => {
    return String( tag ).startsWith( '#' ) ? tag : `#${tag}`
  })

  return [...properties, ...tags.map(({ tag }) => {
    return tag
  })]
}

/** The text of an open note. Positions outside of it end up at the nearest place inside, as in the real editor. */
export class Editor {
  cursor = { line: 0, ch: 0 }

  constructor( text ) {
    this.text = text
  }
  getValue() {
    return this.text
  }
  getCursor() {
    return this.cursor
  }
  #offset({ line, ch }) {
    const lines = this.text.split( '\n' )
    if ( line >= lines.length ) return this.text.length
    return [...lines.slice( 0, line ), lines[line].slice( 0, ch )].join( '\n' ).length
  }
  offsetToPos( offset ) {
    const lines = this.text.slice( 0, offset ).split( '\n' )
    return { line: lines.length - 1, ch: lines.at( -1 ).length }
  }
  replaceRange( text, from, to = from ) {
    const [start, end] = [this.#offset( from ), this.#offset( to )]
    if ( start > end ) throw new RangeError( `Invalid change range ${start} to ${end}` )
    this.text = this.text.slice( 0, start ) + text + this.text.slice( end )
  }
}

export class MarkdownView {
  reloads = 0
  leaf = {
    rebuildView: () => {
      this.reloads++
    }
  }

  constructor( file, text ) {
    this.file = file
    this.editor = new Editor( text )
  }
}

export class App {
  /** Path of each file with its text and its properties. */
  notes = new Map()
  opened = []
  activeView = null

  constructor() {
    const files = new Map()
    const fileAt = ( path ) => {
      if ( !this.notes.has( path )) return null
      if ( !files.has( path )) files.set( path, new TFile( path ))
      return files.get( path )
    }

    this.vault = {
      getMarkdownFiles: () => {
        return [...this.notes.keys()].filter(( path ) => {
          return path.endsWith( '.md' )
        }).map( fileAt )
      },
      cachedRead: async ({ path }) => {
        return this.notes.get( path ).text
      },
      getAbstractFileByPath: fileAt,
      getResourcePath: ({ path }) => {
        return `app://vault/${encodeURI( path )}?1`
      },
    }
    this.metadataCache = {
      getFileCache: ({ path }) => {
        const { text, frontmatter, unread } = this.notes.get( path )
        if ( unread ) return null // new or changed a moment ago, or the app is still starting
        const tags = [...text.replace( /^---\n[^]*?\n---\n/, '' ).matchAll( /(?:^|\s)(#[\w/-]+)/g )]
        return {
          ...( frontmatter ? { frontmatter } : {}),
          ...( tags.length ? { tags: tags.map(( [, tag] ) => {
            return { tag }
          }) } : {}),
        }
      },
    }
    this.workspace = {
      containerEl: document.body.createDiv({ cls: 'workspace' }),
      getActiveViewOfType: ( type ) => {
        return this.activeView instanceof type ? this.activeView : null
      },
      on: ( name, run ) => {
        if ( name !== 'file-open' ) throw new Error( `the stand-in does not know the event ${name}` )
        this.opened.push( run )
        return run
      },
    }
  }

  /** Opens a note in the editor, or closes the last one. */
  async open( path ) {
    this.activeView = path ? new MarkdownView( this.vault.getAbstractFileByPath( path ), this.notes.get( path ).text ) : null
    await Promise.all( this.opened.map(( run ) => {
      return run( this.activeView?.file ?? null )
    }))
    return this.activeView
  }
}

export class Plugin {
  /** What the plugin adds to the app, by its name or place. */
  added = { blocks: {}, postProcessors: [], commands: {}, ribbon: {}, settingTabs: [], statusBar: [] }
  cleanups = []
  saved = null

  constructor( app, manifest ) {
    this.app = app
    this.manifest = manifest
  }
  async loadData() {
    return structuredClone( this.saved )
  }
  async saveData( data ) {
    this.saved = structuredClone( data )
  }
  registerMarkdownCodeBlockProcessor( language, run ) {
    this.added.blocks[language] = run
  }
  registerMarkdownPostProcessor( run ) {
    this.added.postProcessors.push( run )
  }
  addCommand( command ) {
    this.added.commands[command.id] = command
  }
  addRibbonIcon( _icon, title, run ) {
    this.added.ribbon[title] = run
  }
  addSettingTab( tab ) {
    this.added.settingTabs.push( tab )
  }
  addStatusBarItem() {
    const item = document.body.createDiv({ cls: 'status-bar-item' })
    this.added.statusBar.push( item )
    return item
  }
  registerEvent() {}
  register( cleanup ) {
    this.cleanups.push( cleanup )
  }
  /** The plugin is switched off. */
  unload() {
    this.cleanups.forEach(( cleanup ) => {
      cleanup()
    })
    this.onunload()
  }
}

export class PluginSettingTab {
  constructor( app ) {
    this.app = app
    this.containerEl = document.createElement( 'div' )
  }
}

class Control {
  setPlaceholder( text ) {
    this.placeholder = text
    return this
  }
  setValue( value ) {
    this.value = value
    return this
  }
  onChange( run ) {
    this.changed = run
    return this
  }
  /** What the user types or switches here. */
  async enter( value ) {
    this.value = value
    await this.changed( value )
  }
}

/** The rows of the settings page that is open, by their names. */
export const rows = new Map()
export class Setting {
  setName( name ) {
    this.name = name
    rows.set( name, this )
    return this
  }
  setDesc( description ) {
    this.description = description
    return this
  }
  addText( build ) {
    this.control = new Control()
    this.control.value = ''
    build( this.control )
    return this
  }
  addToggle( build ) {
    this.control = new Control()
    this.control.value = false
    build( this.control )
    return this
  }
}
