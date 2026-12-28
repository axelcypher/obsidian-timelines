// The settings page and the counter in the status bar.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { draw, event, printed, read, start, write } from './helpers.mjs'
import { rows } from './stubs/obsidian.mjs'

const KEYS = { startDateKey: ['born'], endDateKey: ['died'], titleKey: ['alias', 'name'] }
const COUNTER = { showEventCounter: true }

/** The settings page of the plugin. */
const page = async ( settings ) => {
  const plugin = await start({}, settings )
  rows.clear()
  plugin.added.settingTabs[0].display()
  return plugin
}
const enter = ( row, value ) => {
  return rows.get( row ).control.enter( value )
}

test( 'the switches show what is saved', async () => {
  const states = () => {
    return ['Chronological direction', 'Show event counter', 'Display note preview on hover'].map(( row ) => {
      return rows.get( row ).control.value
    })
  }
  await page()
  assert.deepEqual( states(), [true, false, true] )
  await page({ sortDirection: false, showEventCounter: true, notePreviewOnHover: false })
  assert.deepEqual( states(), [false, true, false] )
})

test( 'every change is saved at once', async () => {
  const plugin = await page({ frontMatterKeys: KEYS })
  const expected = structuredClone( plugin.settings )
  for ( const [row, value, key] of [
    ['Default timeline tag', 'history', 'timelineTag'],
    ['Chronological direction', false, 'sortDirection'],
    ['Event element tag (HTML)', 'span', 'eventElement'],
    ['Maximum padding on dates', '10', 'maxDigits'],
    ['Show event counter', true, 'showEventCounter'],
    ['Display note preview on hover', false, 'notePreviewOnHover'],
    ['Vertical Timeline Date Display Format', 'YYYY', 'verticalTimelineDateDisplayFormat'],
  ] ) {
    await enter( row, value )
    expected[key] = value
    assert.deepEqual( plugin.saved, expected, row )
  }
  for ( const [row, key] of [
    ['Start date keys', 'startDateKey'], ['End date keys', 'endDateKey'], ['Title keys', 'titleKey']
  ] ) {
    await enter( row, 'one,two' )
    expected.frontMatterKeys[key] = ['one', 'two']
    assert.deepEqual( plugin.saved, expected, row )
  }
})

test( 'a change counts for the next timeline', async () => {
  const plugin = await page()
  write( plugin.app, {
    'A.md': `#timeline ${event({ 'start-date': '1' })}`,
    'B.md': `#history ${event({ 'start-date': '2' })} ${event({ 'start-date': '3', title: 'C' })}`
  })
  const lines = async () => {
    return read( await draw( plugin, 'tags=', 'dateFormat=YYYY' ))
  }
  assert.deepEqual( await lines(), ['1: A'] )
  await enter( 'Default timeline tag', 'history' )
  await enter( 'Chronological direction', false )
  assert.deepEqual( await lines(), ['3: C', '2: B'] )
})

test( 'values the plugin cannot use are not saved', async () => {
  const plugin = await page()
  await enter( 'Event element tag (HTML)', 'script' )
  await enter( 'Maximum padding on dates', 'many' )
  await enter( 'Maximum padding on dates', '0' )
  assert.equal( plugin.saved, null )
  assert.equal( plugin.settings.eventElement, 'div' )
  assert.equal( plugin.settings.maxDigits, '5' )
})

test( 'settings of an older version are filled up with the defaults', async () => {
  const { settings } = await start({}, { timelineTag: 'history' })
  assert.equal( settings.timelineTag, 'history' )
  assert.equal( settings.eventElement, 'div' )
  assert.deepEqual( settings.frontMatterKeys.startDateKey, ['startDate', 'start-date'] )
})

test( 'the debug mode explains itself in the console and is never saved', async () => {
  const plugin = await page()
  const lines = async () => {
    printed.log.length = 0
    await draw( plugin, 'tags=' )
    return printed.log.length
  }
  assert.equal( rows.get( 'Debug mode' ).control.value, false )
  assert.equal( await lines(), 0 )
  await enter( 'Debug mode', true )
  assert.ok( await lines() > 0 )
  await enter( 'Debug mode', false )
  assert.equal( await lines(), 0 )
  assert.equal( plugin.saved, null )
})

test( 'the text fields show what is saved', async () => {
  await page({ timelineTag: 'history', verticalTimelineDateDisplayFormat: 'D MMM YYYY', frontMatterKeys: KEYS })
  assert.equal( rows.get( 'Default timeline tag' ).control.value, 'history' )
  assert.equal( rows.get( 'Start date keys' ).control.value, 'born' )
  assert.equal( rows.get( 'Title keys' ).control.value, 'alias,name' )
  assert.equal( rows.get( 'Vertical Timeline Date Display Format' ).control.value, 'D MMM YYYY' )
})

test( 'an emptied tag falls back to the usual one', async () => {
  const plugin = await page()
  write( plugin.app, { 'A.md': `#timeline ${event({ 'start-date': '1' })}` })
  await enter( 'Default timeline tag', '' )
  assert.deepEqual( read( await draw( plugin, 'tags=', 'dateFormat=YYYY' )), ['1: A'] )
})

test( 'spaces between the keys do not matter', async () => {
  const plugin = await page({ frontMatterKeys: KEYS })
  await enter( 'Start date keys', 'born, fc-date' )
  assert.deepEqual( plugin.settings.frontMatterKeys.startDateKey, ['born', 'fc-date'] )
})

test( 'emptied keys fall back to the usual ones, which no change can touch', async () => {
  const plugin = await page()
  await enter( 'Start date keys', 'born' )
  assert.deepEqual( plugin.settings.frontMatterKeys.startDateKey, ['born'] )
  await enter( 'Start date keys', ' , ' )
  assert.deepEqual( plugin.settings.frontMatterKeys.startDateKey, ['startDate', 'start-date'] )
})

const later = () => {
  return new Promise( setImmediate ) // the plugin does not wait for the counter itself
}

/** What the status bar says, or nothing when the plugin has no place there. */
const counter = async ( plugin ) => {
  await later()
  const visible = plugin.added.statusBar.filter(( item ) => {
    return item.isConnected
  })
  assert.ok( visible.length < 2 )
  return visible[0]?.textContent
}

test( 'the counter names the events of the open note, in its text and its properties', async () => {
  const one = event({ 'start-date': '1' })
  const properties = { frontmatter: { startDate: '1', showOnTimeline: true }, text: `${one}\n${one}` }
  const plugin = await start({ 'None.md': 'Text', 'One.md': one, 'Three.md': properties }, COUNTER )
  assert.equal( await counter( plugin ), '' )
  const said = {}
  for ( const name of ['None', 'One', 'Three'] ) {
    await plugin.app.open( `${name}.md` )
    said[name] = await counter( plugin )
  }
  assert.deepEqual( said, { None: 'Timeline: No events', One: 'Timeline: 1 event', Three: 'Timeline: 3 events' })
})

test( 'the counter appears and goes with its switch', async () => {
  const plugin = await page()
  write( plugin.app, { 'One.md': event({ 'start-date': '1' }) })
  await plugin.app.open( 'One.md' )
  assert.equal( await counter( plugin ), undefined )
  await enter( 'Show event counter', true )
  assert.equal( await counter( plugin ), 'Timeline: 1 event' )
  await enter( 'Show event counter', false )
  assert.equal( await counter( plugin ), undefined )
})

test( 'the counter comes back when it is switched on again', async () => {
  const plugin = await page( COUNTER )
  await enter( 'Show event counter', false )
  await enter( 'Show event counter', true )
  assert.notEqual( await counter( plugin ), undefined )
})

test( 'switched off and on again the counter still follows the open note only once', async () => {
  const plugin = await page( COUNTER )
  write( plugin.app, { 'One.md': event({ 'start-date': '1' }) })
  await enter( 'Show event counter', false )
  await enter( 'Show event counter', true )
  await plugin.app.open( 'One.md' )
  assert.equal( await counter( plugin ), 'Timeline: 1 event' )
  assert.equal( plugin.app.opened.length, 1 )
})

test( 'a note with properties but without an event has no events', async () => {
  const plugin = await start({ 'A.md': { frontmatter: { tags: ['recipe'] } } }, COUNTER )
  await plugin.app.open( 'A.md' )
  assert.equal( await counter( plugin ), 'Timeline: No events' )
})

test( 'an inserted event is counted at once', async () => {
  const plugin = await start({ 'A.md': '' }, COUNTER )
  await plugin.app.open( 'A.md' )
  await plugin.commands.createTimelineEventInCurrentNote()
  assert.equal( await counter( plugin ), 'Timeline: 1 event' )
})

test( 'without an open note the counter is empty', async () => {
  const plugin = await start({ 'A.md': event({ 'start-date': '1' }) }, COUNTER )
  await plugin.app.open( 'A.md' )
  await plugin.app.open( null )
  assert.equal( await counter( plugin ), '' )
})

test( 'the page says how the counter is set at the beginning', async () => {
  const { settings } = await page()
  const [, said] = rows.get( 'Show event counter' ).description.match( /Default: (on|off)/ )
  assert.equal( said, settings.showEventCounter ? 'on' : 'off' )
})
