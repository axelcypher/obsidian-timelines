// The labels on events in the open notes, for a style sheet of the user that shows them.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { printed, start } from './helpers.mjs'
import { drawFrame } from './stubs/page.mjs'

/** An event as an element of the page. */
const element = ( attributes, text = '' ) => {
  const el = document.createElement( 'div' )
  el.className = 'ob-timelines'
  Object.entries( attributes ).forEach(( [name, value] ) => {
    el.setAttribute( `data-${name}`, value )
  })
  el.setText( text )
  return el
}

const labels = ( el ) => {
  return [el.getAttribute( 'data-timeline-event-label' ), el.getAttribute( 'data-timeline-description-label' )]
}

/** The labels an event gets in a note that is shown. */
const labelled = async ( attributes, text, settings ) => {
  const plugin = await start({}, settings )
  const el = element( attributes, text )
  plugin.added.postProcessors[0]( el )
  return labels( el )
}

/** Puts the element into the open workspace and waits until the plugin has seen it. */
const settle = async () => {
  await new Promise( setImmediate )
  return drawFrame()
}

test( 'the label names the dates and the title', async () => {
  const day = { 'start-date': '1499-03-28-00' }
  assert.deepEqual( await labelled({ ...day, title: 'An example' }), ['1499-3-28: An example', ''] )
  assert.deepEqual( await labelled( day ), ['1499-3-28', ''] )
  assert.deepEqual( await labelled({ ...day, 'end-date': '1501-00-00-00', title: 'Voyage', era: 'AD' }),
    ['1499-3-28 AD – 1501 AD: Voyage', ''] )
  assert.deepEqual( await labelled({ ...day, 'end-date': '1499-3-28-0' }), ['1499-3-28', ''] )
  assert.deepEqual( await labelled({ title: 'No date yet' }), ['No date yet', ''] )
  assert.deepEqual( await labelled({}), ['', ''] )
})

test( 'the description is a label only while the event has no text', async () => {
  assert.deepEqual( await labelled({ title: 'A', description: 'Short' }), ['A', 'Short'] )
  assert.deepEqual( await labelled({ title: 'A', description: 'Short' }, ' \n ' ), ['A', 'Short'] )
  assert.deepEqual( await labelled({ title: 'A', description: 'Short' }, 'Text' ), ['A', ''] )
  assert.deepEqual( await labelled({ 'start-date': '1-0-0-0', description: 'Short' }), ['1', 'Short'] )
})

test( 'the label uses the format of the settings and the years as the event wants them', async () => {
  const settings = { verticalTimelineDateDisplayFormat: 'D MMM YYYY' }
  const span = { 'start-date': '1499-3-28', 'end-date': '1501-1-2', title: 'A' }
  assert.deepEqual( await labelled( span, '', settings ), ['28th March 1499 – 2nd January 1501: A', ''] )

  const old = {
    'start-date': '-4560000000', 'end-date': '-3500000000', 'year-scale': '1000000000', 'year-unit': 'Mrd',
    'year-locale': 'de-DE', 'year-precision': '1', 'year-absolute': 'true'
  }
  assert.deepEqual( await labelled( old, '', { verticalTimelineDateDisplayFormat: 'YYYY' }), ['4,6 Mrd – 3,5 Mrd', ''] )
})

test( 'one event that cannot be read leaves the others their labels', async () => {
  printed.warn.length = 0
  const plugin = await start()
  const section = document.createElement( 'div' )
  const [broken, fine] = [element({ 'start-date': 'spring' }), element({ 'start-date': '2000-0-0-0' })]
  section.appendChild( broken )
  section.createDiv().appendChild( fine )
  section.createDiv({ cls: 'other' })
  plugin.added.postProcessors[0]( section )

  assert.deepEqual( labels( broken ), [null, null] )
  assert.deepEqual( labels( fine ), ['2000', ''] )
  assert.match( printed.warn.join(), /Could not format timeline event attributes/ )
})

test( 'events get their labels wherever they appear in the workspace, and new ones when they change', async () => {
  const plugin = await start()
  const { containerEl } = plugin.app.workspace
  const el = element({ 'start-date': '2000-0-0-0', title: 'A' })
  const paragraph = document.createElement( 'p' )
  paragraph.appendChild( el )
  containerEl.appendChild( paragraph )
  await settle()
  assert.deepEqual( labels( el ), ['2000: A', ''] )

  el.setAttribute( 'data-title', 'B' )
  el.setAttribute( 'data-start-date', '1999-0-0-0' )
  assert.equal( await settle(), 1 ) // both changes are done in one go
  assert.deepEqual( labels( el ), ['1999: B', ''] )
  assert.equal( await settle(), 0 ) // the labels themselves are no change
  assert.equal( plugin.pendingEventElements.size, 0 )

  containerEl.createDiv({ text: 'Text', cls: 'other' }).setText( 'More text' )
  assert.equal( await settle(), 0 ) // nor is anything that has no event
  plugin.unload()
})

test( 'every value a label shows changes it', async () => {
  const plugin = await start()
  const { containerEl } = plugin.app.workspace
  const el = containerEl.appendChild( element({ 'start-date': '-1500-0-0-0' }))
  await settle()
  const changes = {
    'data-title': ['A', '-1500: A'],
    'data-start-date': ['-2000-0-0-0', '-2000: A'],
    'data-end-date': ['-1000-0-0-0', '-2000 – -1000: A'],
    'data-year-locale': ['de-DE', '-2.000 – -1.000: A'],
    'data-year-scale': ['300', '-6,667 – -3,333: A'],
    'data-year-precision': ['1', '-6,7 – -3,3: A'],
    'data-year-unit': ['x', '-6,7 x – -3,3 x: A'],
    'data-year-absolute': ['true', '6,7 x – 3,3 x: A'],
    'data-era': ['BC', '6,7 x BC – 3,3 x BC: A'],
  }
  for ( const [name, [value, label]] of Object.entries( changes )) {
    el.setAttribute( name, value )
    await settle()
    assert.deepEqual( labels( el ), [label, ''], name )
  }
  el.setAttribute( 'data-description', 'Short' )
  await settle()
  assert.equal( labels( el )[1], 'Short' )

  const later = element({ title: 'B' })
  later.className = ''
  containerEl.appendChild( later )
  await settle()
  assert.deepEqual( labels( later ), [null, null] )
  later.addClass( 'ob-timelines' )
  await settle()
  assert.deepEqual( labels( later ), ['B', ''] )
  plugin.unload()
})

test( 'events that are open when the plugin starts get their labels', async () => {
  const plugin = await start()
  const { containerEl } = plugin.app.workspace
  const el = element({ 'start-date': '2000-0-0-0' })
  containerEl.appendChild( element({}))
  await new Promise( setImmediate )
  plugin.unload() // while the first one waits for its turn
  assert.equal( plugin.pendingEventElements.size, 0 )
  containerEl.appendChild( el )
  assert.equal( await settle(), 0 )
  await plugin.onload()
  await settle()
  assert.deepEqual( labels( el ), ['2000', ''] )
  plugin.unload()
})

test( 'events that are gone before their turn are left alone, and so is everything after switching off', async () => {
  const plugin = await start()
  const { containerEl } = plugin.app.workspace
  const gone = containerEl.appendChild( element({ 'start-date': '2000-0-0-0' }))
  await new Promise( setImmediate )
  gone.remove()
  drawFrame()
  assert.deepEqual( labels( gone ), [null, null] )

  const waiting = containerEl.appendChild( element({ 'start-date': '2001-0-0-0' }))
  await new Promise( setImmediate )
  plugin.unload()
  assert.equal( drawFrame(), 0 )
  const late = containerEl.appendChild( element({ 'start-date': '2002-0-0-0' }))
  assert.equal( await settle(), 0 )
  assert.deepEqual( [labels( waiting ), labels( late )], [[null, null], [null, null]] )
})
