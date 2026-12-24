// Runs the plugin on notes that only exist in memory.
import './stubs/page.mjs'
import { App } from './stubs/obsidian.mjs'
import TimelinesPlugin from '../build/test/main.mjs'

/** What the plugin prints, by kind, instead of filling the report of the tests. */
export const printed = { log: [], warn: [], error: [] }
Object.entries( printed ).forEach(( [kind, lines] ) => {
  console[kind] = ( ...parts ) => {
    lines.push( parts.map( String ).join( ' ' ))
  }
})

/** An event in the text of a note: `event({ 'start-date': '1969-7-20' }, 'One small step' )`. */
export const event = ( attributes, text = '' ) => {
  const data = Object.entries( attributes ).map(( [name, value] ) => {
    return ` data-${name}="${value}"`
  })
  return `<div class="ob-timelines"${data.join( '' )}>${text}</div>`
}

/**
 * Notes by path. A text is the note itself, an object has its `frontmatter` with the values Obsidian
 * reads from the properties, its `text` and `unread` while Obsidian does not know the note yet.
 */
export const write = ( app, notes ) => {
  Object.entries( notes ).forEach(( [path, note] ) => {
    const { frontmatter, text = '', unread = false } = typeof note === 'string' ? { text: note } : note
    const properties = frontmatter ? `---\n${JSON.stringify( frontmatter )}\n---\n` : ''
    app.notes.set( path, { text: properties + text, frontmatter, unread })
  })
}

/** Starts the plugin in a vault with these notes, with the settings saved earlier. */
export const start = async ( notes = {}, settings = null ) => {
  const app = new App()
  write( app, notes )

  const plugin = new TimelinesPlugin( app, { id: 'axlc-timelines-revamped', name: 'Timelines (Revamped)' })
  plugin.saved = settings
  await plugin.onload()
  return plugin
}

/** Draws a code block with these lines. */
export const draw = async ( plugin, ...lines ) => {
  const el = document.createElement( 'div' )
  await plugin.added.blocks['ob-timeline']( lines.join( '\n' ), el )
  return el
}

/** The vertical timeline as it is read, one line for each date: "1969-7-20: Moon landing, Splashdown". */
export const read = ( el ) => {
  return el.querySelectorAll( '.timeline-container' ).map(( date ) => {
    const titles = date.querySelectorAll( 'h3' ).map(( title ) => {
      return title.textContent
    })
    return `${date.querySelector( 'h2' ).textContent}: ${titles.join( ', ' )}`.replace( /: $/, '' )
  })
}
