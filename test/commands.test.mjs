// The commands that write into the open note.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { draw, event, read, start, write } from './helpers.mjs'
import { notices } from './stubs/obsidian.mjs'

const run = async ( plugin, id ) => {
  const result = plugin.added.commands[id].checkCallback( false )
  await new Promise( setImmediate ) // the command does not hand back what it is still doing
  return result
}

/** The note after a command was run on this text. */
const after = async ( id, text, { cursor, notes = {}, settings, times = 1 } = {}) => {
  const plugin = await start({ ...notes, 'Open.md': text }, settings )
  const { editor } = await plugin.app.open( 'Open.md' )
  if ( cursor ) editor.cursor = cursor
  for ( let i = 0; i < times; i++ ) await run( plugin, id )
  return editor.text
}

const EMPTY_EVENT = `<div class="ob-timelines"
\tdata-title=""
\tdata-description=""
\tdata-start-date=""
\tdata-end-date=""
\tdata-classes=""
\tdata-color=""
\tdata-era=""
\tdata-year-scale=""
\tdata-year-unit=""
\tdata-year-locale=""
\tdata-year-precision=""
\tdata-year-absolute=""
\tdata-group=""
\tdata-path=""
\tdata-points-to=""
\tdata-type=""
\tdata-tags="">
\tNew Event
</div>
`

test( 'an event is inserted at the cursor, the rest of the note stays', async () => {
  const text = await after( 'insert-timeline-event', '# History\n\nBefore after', { cursor: { line: 2, ch: 7 } })
  assert.equal( text, `# History\n\nBefore ${EMPTY_EVENT}after` )
})

test( 'an event is inserted with the element chosen in the settings', async () => {
  const text = await after( 'insert-timeline-event', '', { settings: { eventElement: 'span' } })
  assert.equal( text, EMPTY_EVENT.replace( '<div', '<span' ).replace( '</div', '</span' ))
})

test( 'an inserted event only needs a date to appear', async () => {
  const text = await after( 'insert-timeline-event', '#timeline ', { cursor: { line: 0, ch: 10 } })
  const plugin = await start({ 'A.md': text.replace( 'data-start-date=""', 'data-start-date="2000-0-0-0"' ) })
  const el = await draw( plugin, 'tags=' )
  assert.deepEqual( read( el ), ['2000: A'] )
  assert.equal( el.querySelector( 'p' ).textContent, 'New Event' )
})

const PROPERTIES = `---
{"title":"","description":"","startDate":"","endDate":"","classes":"","color":"","era":"","yearScale":"",\
"yearUnit":"","yearLocale":"","yearPrecision":"","yearAbsolute":"","group":"","path":"","pointsTo":"","type":"",\
"tags":[],"showOnTimeline":true}
---

`

test( 'an event as properties goes in front of the note, wherever the cursor is', async () => {
  const text = await after( 'insert-timeline-event-frontmatter', '# History\n\nText', { cursor: { line: 2, ch: 4 } })
  assert.equal( text, `${PROPERTIES}# History\n\nText` )
})

test( 'an event as properties only needs a date and the tag to appear', async () => {
  const [, properties] = PROPERTIES.split( '---' )
  const frontmatter = { ...JSON.parse( properties ), startDate: '2000-0-0-0', tags: ['timeline'] }
  assert.deepEqual( read( await draw( await start({ 'A.md': { frontmatter } }), 'tags=' )), ['2000: A'] )
})

test( 'an event as properties keeps the properties the note already has', async () => {
  const text = await after( 'insert-timeline-event-frontmatter', '---\ntags: [timeline, space]\n---\n\nText' )
  const [, properties, rest] = text.split( /^---$/m )
  assert.match( properties, /startDate/ )
  assert.match( properties, /tags: \[timeline, space\]/ )
  assert.equal( rest, '\n\nText' )
})

test( 'an event as properties only adds what is missing, under any name it may have', async () => {
  const old = 'tags:\n  - space\nstart-date: 1879 # born\n"title": Albert\nyear-unit: AD\ndescription: |\n  Text\n\n  More\n'
  const text = await after( 'insert-timeline-event-frontmatter', `---\n${old}---\nText\n---\n`, { times: 2 })
  assert.equal( text, `---\n${old}endDate: ""\nclasses: ""\ncolor: ""\nera: ""\nyearScale: ""\nyearLocale: ""
yearPrecision: ""\nyearAbsolute: ""\ngroup: ""\npath: ""\npointsTo: ""\ntype: ""\nshowOnTimeline: true\n---\nText\n---\n` )
})

test( 'an event as properties also fits into empty ones and into those in braces', async () => {
  const read = async ( text, times ) => {
    const result = await after( 'insert-timeline-event-frontmatter', text, { times })
    return [JSON.parse( /^---\n(\{.*\})\n---/.exec( result )?.[1] ?? 'null' ), result]
  }
  assert.match(( await read( '---\n---\nText' ))[1], /^---\ntitle: ""\n[^]*showOnTimeline: true\n---\nText$/ )
  assert.equal(( await read( 'Text', 2 ))[1], `${PROPERTIES}Text` )
  const [properties] = await read( '---\n{"tags":["space"],"title":"A {b}"}\n---\nText' )
  assert.deepEqual( [properties.tags, properties.title, properties.showOnTimeline], [['space'], 'A {b}', true] )
})

test( 'a note whose properties cannot be read stays as it is', async () => {
  for ( const text of ['---\nonly text\n---\nText', '---\n{"tags": [}\n---\nText'] ) {
    notices.length = 0
    assert.equal( await after( 'insert-timeline-event-frontmatter', text ), text )
    assert.equal( notices.length, 1 )
  }
})

const STATIC = {
  'Moon landing.md': `#test #now #timeline\n${event({ 'start-date': '1969-7-20' }, 'One small step' )}`,
  'Mir.md': `#test #timeline\n${event({ 'start-date': '1986-2-19' }, 'Without the second tag' )}`,
}
const BEGIN = "<!--TIMELINE BEGIN tags='test;now'-->"
const END = '<!--TIMELINE END-->'

/** The titles between the two comments of a static timeline and the note around them. */
const split = ( text ) => {
  const [before, rest = ''] = text.split( BEGIN )
  const [html, after = ''] = rest.split( END )
  const titles = [...html.matchAll( /<h3><a [^>]*>([^<]*)<\/a><\/h3>/g )].map(( [, title] ) => {
    return title
  })
  return { before, html: html.trim(), titles, after }
}

test( 'a static timeline is written between its comments', async () => {
  const text = await after( 'render-static-timeline', `\n${BEGIN}${END}\nText after`, { notes: STATIC })
  const { before, html, titles, after: rest } = split( text )

  assert.deepEqual( titles, ['Moon landing'] )
  assert.equal( before, '\n' )
  assert.equal( rest, '\nText after' )
  assert.match( html, /^<div xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"><div class="timeline">/ )
  assert.match( html, /<h2 style="text-align: left;">1969-7-20.*<\/h2>/ )
  assert.match( html, /<p>One small step<\/p>/ )
  assert.match( html, /<div class="timeline-rendered">[^<]*\d{4}[^<]*<\/div><\/div>$/ )
})

test( 'a static timeline is replaced when it is written again', async () => {
  const plugin = await start({ ...STATIC, 'Open.md': `\n${BEGIN}${END}\nText after` })
  const { editor } = await plugin.app.open( 'Open.md' )
  await run( plugin, 'render-static-timeline' )
  assert.deepEqual( split( editor.text ).titles, ['Moon landing'] )

  write( plugin.app, {
    'Moon landing.md': '', 'Apollo 12.md': `#test #now #timeline\n${event({ 'start-date': '1969-11-19' })}`
  })
  await run( plugin, 'render-static-timeline' )
  assert.deepEqual( split( editor.text ).titles, ['Apollo 12'] )
  assert.equal( split( editor.text ).after, '\nText after' )
})

test( 'the comments of a static timeline may be in small letters and with either kind of quotes', async () => {
  for ( const begin of ['<!--TIMELINE BEGIN tags="test;now"-->', "<!--timeline begin tags='test;now'-->"] ) {
    const text = await after( 'render-static-timeline', `\n${begin}<!--timeline end-->`, { notes: STATIC })
    assert.match( text, />Moon landing<\/a>/ )
  }
})

test( 'without the comments of a static timeline the note stays as it is', async () => {
  for ( const text of ['# History\n\nText', `${BEGIN}\nText`, '<!--TIMELINE BEGIN-->\n<!--TIMELINE END-->'] ) {
    assert.equal( await after( 'render-static-timeline', text, { notes: STATIC }), text )
  }
})

for ( const [where, before] of Object.entries({
  'below a heading': '# History\n\n',
  'below properties': '---\ntags: [history]\n---\n\n',
  'below another comment and a long line': `<!-- check the dates -->\n${'A long paragraph. '.repeat( 20 )}\n\n`,
})) {
  test( `a static timeline is written between its comments ${where}`, async () => {
    const text = await after( 'render-static-timeline', `${before}${BEGIN}\n\n${END}\nText after`, { notes: STATIC })
    const written = split( text )
    assert.equal( written.before, before )
    assert.deepEqual( written.titles, ['Moon landing'] )
    assert.equal( written.after, '\nText after' )
  })
}

test( 'a static timeline as in the docs is replaced when it is written again', async () => {
  const text = await after( 'render-static-timeline', `${BEGIN}\n\n${END}`, { notes: STATIC, times: 2 })
  assert.deepEqual( split( text ).titles, ['Moon landing'] )
  assert.equal( text.split( '<div xmlns=' ).length, 2 )
})

test( 'the text between two static timelines stays', async () => {
  const text = await after( 'render-static-timeline', `\n${BEGIN}${END} Between ${BEGIN}${END}`, { notes: STATIC })
  assert.match( text, / Between / )
})

test( 'text written while a static timeline is being built stays', async () => {
  const plugin = await start({ ...STATIC, 'Open.md': `# History\n\n${BEGIN}\n\n${END}\nText after` })
  const { editor } = await plugin.app.open( 'Open.md' )
  const done = run( plugin, 'render-static-timeline' )
  editor.text = `Written meanwhile\n${editor.text}`
  await done
  const { before, titles, after: rest } = split( editor.text )
  assert.equal( before, 'Written meanwhile\n# History\n\n' )
  assert.deepEqual( titles, ['Moon landing'] )
  assert.equal( rest, '\nText after' )
})

test( 'the note is drawn again on request', async () => {
  const plugin = await start({ 'Open.md': '' })
  const view = await plugin.app.open( 'Open.md' )
  await run( plugin, 'reload-open-note' )
  assert.equal( view.reloads, 1 )
})

test( 'the commands are only offered while a note is open, and offering them changes nothing', async () => {
  const text = `\n${BEGIN}${END}`
  const plugin = await start({ ...STATIC, 'Open.md': text })
  const commands = Object.values( plugin.added.commands )
  assert.deepEqual( commands.map(({ name }) => {
    return name
  }), [
    'Render static timeline', 'Insert timeline event', 'Insert timeline event (frontmatter)', 'Reload current note'
  ] )

  commands.forEach(( command ) => {
    assert.ok( !command.checkCallback( true ), command.name )
  })
  const view = await plugin.app.open( 'Open.md' )
  commands.forEach(( command ) => {
    assert.equal( command.checkCallback( true ), true, command.name )
  })
  await new Promise( setImmediate )
  assert.equal( view.editor.text, text )
  assert.equal( view.reloads, 0 )
})

test( 'the two buttons at the side insert the same as the commands', async () => {
  const plugin = await start({ 'Open.md': '' })
  const { editor } = await plugin.app.open( 'Open.md' )
  await plugin.added.ribbon['Insert Timeline Event']()
  assert.equal( editor.text, EMPTY_EVENT )

  editor.text = ''
  await plugin.added.ribbon['Insert Timeline Event (Frontmatter)']()
  assert.equal( editor.text, PROPERTIES )
})

test( 'without an open note a button says so', {
  todo: 'BUG TL-29: nothing happens, the reason only stands in the console'
}, async () => {
  notices.length = 0
  const plugin = await start()
  await plugin.added.ribbon['Insert Timeline Event']()
  assert.equal( notices.length, 1 )
})
