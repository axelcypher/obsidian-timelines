// The code block: its lines, and which notes and events it shows.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { draw, event, printed, read, start } from './helpers.mjs'
import { notices } from './stubs/obsidian.mjs'
import { drawn } from './stubs/vis-timeline.mjs'

const YEAR = 'dateFormat=YYYY'

/** The vertical timeline of a code block, one line for each date. */
const shown = async ( notes, lines, settings ) => {
  return read( await draw( await start( notes, settings ), ...[lines].flat()))
}

/** A note with these tags and one event in this year. */
const tagged = ( tags, year = '2000' ) => {
  return `${tags}\n${event({ 'start-date': year })}`
}

/** The options handed to the horizontal timeline. */
const flat = async ( ...lines ) => {
  await draw( await start({ 'A.md': tagged( '#timeline' ) }), 'tags=', 'type=flat', ...lines )
  return drawn.at( -1 ).options
}

const isDay = ( date, year, month, day ) => {
  const expected = new Date( 2000, month - 1, day )
  expected.setFullYear( year )
  assert.equal( date.toDateString(), expected.toDateString())
}

test( 'only notes with all tags and the tag for timelines are shown', async () => {
  const notes = {
    'All.md': tagged( '#timeline #space #war', '1' ),
    'Without one.md': tagged( '#timeline #space', '2' ),
    'Without the tag for timelines.md': tagged( '#space #war', '3' ),
    'Without tags.md': tagged( '', '4' ),
    'folder/In a folder.md': tagged( '#war #space #more #timeline', '5' ),
  }
  assert.deepEqual( await shown( notes, ['tags=space;war', YEAR] ), ['1: All', '5: In a folder'] )
  assert.deepEqual( await shown( notes, ['  tags= space ; war ;', '', 'dateFormat= YYYY '] ), ['1: All', '5: In a folder'] )
  assert.deepEqual( await shown( notes, ['tags=', YEAR] ), ['1: All', '2: Without one', '5: In a folder'] )
})

test( 'of tags separated by | one is enough, those separated by ; are still needed', async () => {
  const notes = {
    'A.md': tagged( '#timeline #a', '1' ),
    'B.md': tagged( '#timeline #b', '2' ),
    'C.md': tagged( '#timeline #c', '3' ),
    'Needed.md': tagged( '#timeline #needed', '4' ),
    'Needed and a.md': tagged( '#timeline #needed #a', '5' ),
  }
  assert.deepEqual( await shown( notes, ['tags=a|b', YEAR] ), ['1: A', '2: B', '5: Needed and a'] )
  assert.deepEqual( await shown( notes, ['tags=needed;a|b', YEAR] ), ['5: Needed and a'] )
})

test( 'a tag also stands for the tags below it', async () => {
  const notes = {
    'World.md': tagged( '#timeline #world', '1' ),
    'North.md': tagged( '#timeline #world/north/coast', '2' ),
    'Worlds.md': tagged( '#timeline #worlds', '3' ),
  }
  assert.deepEqual( await shown( notes, ['tags=world', YEAR] ), ['1: World', '2: North'] )
  assert.deepEqual( await shown( notes, ['tags=world/north', YEAR] ), ['2: North'] )
  assert.deepEqual( await shown({ 'A.md': tagged( '#timeline/world' ) }, ['tags=', YEAR] ), ['2000: A'] )
})

test( 'of two tags below the same tag only these are shown', {
  todo: 'BUG TL-8: the tag above them is enough, every note below it is shown'
}, async () => {
  const notes = {
    'North.md': tagged( '#timeline #world/north', '1' ),
    'South.md': tagged( '#timeline #world/south', '2' ),
    'East.md': tagged( '#timeline #world/east', '3' ),
  }
  assert.deepEqual( await shown( notes, ['tags=world/north|world/south', YEAR] ), ['1: North', '2: South'] )
})

test( 'tags match however they are written', {
  todo: 'BUG TL-17: other capital letters and a # in the code block are not recognized'
}, async () => {
  assert.deepEqual( await shown({ 'A.md': tagged( '#Timeline #space' ) }, ['tags=Space', YEAR] ), ['2000: A'] )
  assert.deepEqual( await shown({ 'A.md': tagged( '#timeline #space' ) }, ['tags=#space', YEAR] ), ['2000: A'] )
})

test( 'the tag for timelines comes from the settings', async () => {
  const notes = { 'A.md': tagged( '#timeline', '1' ), 'B.md': tagged( '#history', '2' ) }
  assert.deepEqual( await shown( notes, ['tags=', YEAR], { timelineTag: 'history' }), ['2: B'] )
})

test( 'without a matching note the tags searched for are named', async () => {
  const el = await draw( await start({ 'A.md': tagged( '#timeline' ) }), 'tags=space;war|peace' )
  assert.equal( el.querySelector( '.empty-timeline' ).textContent,
    "No events found for tags: [ 'space', 'timeline', 'war', 'peace' ]" )
  assert.equal( el.children.length, 1 )
})

test( 'a matching note without an event also gets the message', {
  todo: 'BUG TL-22: the place stays empty without a word'
}, async () => {
  const el = await draw( await start({ 'A.md': '#timeline' }), 'tags=' )
  assert.match( el.textContent, /No events found/ )
})

test( 'spaces around the = and empty lines do not matter', {
  todo: 'BUG TL-5: the tags are not recognized, all notes of the vault are shown; a line of spaces shows nothing'
}, async () => {
  const notes = { 'A.md': tagged( '#timeline #space', '1' ), 'B.md': tagged( 'no tag', '2' ) }
  assert.deepEqual( await shown( notes, ['tags = space', YEAR] ), ['1: A'] )
  assert.deepEqual( await shown( notes, ['tags=space', '  ', YEAR] ), ['1: A'] )
})

test( 'without the line for tags only the notes with the tag for timelines are shown', {
  todo: 'BUG TL-5: all notes of the vault are shown'
}, async () => {
  const notes = { 'A.md': tagged( '#timeline', '1' ), 'B.md': tagged( 'no tag', '2' ) }
  assert.deepEqual( await shown( notes, YEAR ), ['1: A'] )
})

test( 'a line without = is skipped', { todo: 'BUG TL-5: the timeline is not drawn at all' }, async () => {
  assert.deepEqual( await shown({ 'A.md': tagged( '#timeline' ) }, ['tags=', 'flat', YEAR] ), ['2000: A'] )
})

test( 'a value may contain =', { todo: 'BUG TL-5: it ends at the second =' }, async () => {
  assert.deepEqual( await shown({ 'A.md': tagged( '#timeline' ) }, ['tags=', 'dateFormat=in = YYYY'] ), ['in = 2000: A'] )
})

test( 'two timelines in one note show their own notes', {
  todo: 'BUG TL-4: both show those of the second, the lines of the code blocks are kept in one place'
}, async () => {
  const plugin = await start({ 'A.md': tagged( '#timeline #space' ), 'B.md': tagged( '#timeline #war' ) })
  const both = await Promise.all( [draw( plugin, 'tags=space', YEAR ), draw( plugin, 'tags=war', YEAR )] )
  assert.deepEqual( both.map( read ), [['2000: A'], ['2000: B']] )
})

test( 'timelines drawn one after the other do not mix their lines', async () => {
  const plugin = await start({ 'A.md': tagged( '#timeline #space', '1-2-3' ), 'B.md': tagged( '#timeline #war', '4-5-6' ) })
  assert.deepEqual( read( await draw( plugin, 'tags=space', 'dateFormat=YYYY' )), ['1: A'] )
  assert.deepEqual( read( await draw( plugin, 'tags=war', 'dateFormat=MM' )), ['5: B'] )
  assert.match( read( await draw( plugin, 'tags=space' ))[0], /^1-2-3/ )
})

test( 'the format for dates comes from the code block, otherwise from the settings', async () => {
  const notes = { 'A.md': tagged( '#timeline', '2024-1-10' ) }
  const settings = { verticalTimelineDateDisplayFormat: 'D MMM YYYY' }
  assert.deepEqual( await shown( notes, 'tags=', settings ), ['10th January 2024: A'] )
  assert.deepEqual( await shown( notes, ['tags=', 'dateFormat=MM/YYYY'], settings ), ['1/2024: A'] )
})

test( 'long years are shortened for the whole timeline and differently for one event', async () => {
  const signed = { 'start-date': '-1230000000', 'year-absolute': 'false', 'year-precision': '2' }
  // An inserted event has all of these, empty until they are needed.
  const empty = { 'year-scale': '', 'year-unit': '', 'year-locale': '', 'year-precision': '', 'year-absolute': '' }
  const earth = { 'start-date': '-4560000000', 'end-date': '-4030000000', type: 'range', ...empty }
  const notes = {
    'Earth.md': `#timeline ${event( earth )}`,
    'Life.md': `#timeline ${event({ 'start-date': '-3500000000', 'year-scale': '1000000', 'year-unit': 'Mio' })}`,
    'Signed.md': `#timeline ${event( signed )}`,
  }
  const lines = ['tags=', 'yearScale=1000000000', 'yearUnit=Mrd', 'yearLocale=de-DE', 'yearAbsolute=TRUE']
  assert.deepEqual( await shown( notes, [...lines, 'yearPrecision=1'] ),
    ['4,6 Mrd: Earth', '4 Mrd', '3.500 Mio: Life', '-1,23 Mrd: Signed'] )
  assert.deepEqual( await shown( notes, [...lines, 'yearPrecision=0'] ),
    ['5 Mrd: Earth', '4 Mrd', '3.500 Mio: Life', '-1,23 Mrd: Signed'] )
})

test( 'impossible values for long years are reported and left out', async () => {
  printed.warn.length = 0
  const notes = { 'A.md': tagged( '#timeline', '-2000' ) }
  const lines = ['tags=', 'yearScale=0', 'yearScale=many', 'yearPrecision=-1', 'yearLocale=en-US', 'yearAbsolute=yes']
  assert.match(( await shown( notes, lines ))[0], /^-2,000/ )
  assert.deepEqual( printed.warn, [
    "Invalid yearScale '0'. Expected a positive number.",
    "Invalid yearScale 'many'. Expected a positive number.",
    "Invalid yearPrecision '-1'. Expected zero or a positive number.",
  ] )
})

test( 'a horizontal timeline shows 1000 BC to 3000 unless told otherwise', async () => {
  const options = await flat()
  isDay( options.start, -1000, 1, 1 )
  isDay( options.end, 3000, 1, 1 )
  isDay( options.min, -3000, 1, 1 )
  isDay( options.max, 3000, 1, 1 )
  assert.equal( options.minHeight, 400 )
  assert.equal( options.zoomMin, 10 )
  assert.equal( options.zoomMax, 315360000000001 )
})

test( 'the lines of the code block set the part shown, the borders, the height and the zoom', async () => {
  const options = await flat(
    'startDate=1950', 'endDate=2010-6-15', 'minDate=1900-2', 'maxDate=2050-12-31', 'divHeight=300', 'zoomOutLimit=5000',
    'zoomInLimit=2500'
  )
  isDay( options.start, 1950, 1, 1 )
  isDay( options.end, 2010, 6, 15 )
  isDay( options.min, 1900, 2, 1 )
  isDay( options.max, 2050, 12, 31 )
  assert.equal( options.minHeight, 300 )
  assert.equal( options.zoomMax, 5000 )
  assert.equal( options.zoomMin, 2500 )
})

test( 'the zoom can be limited by name', async () => {
  const day = 24 * 60 * 60 * 1000
  const limits = { day, week: 7 * day, 'month-detail': 31 * day, 'month-vague': 32 * day, year: 372 * day }
  for ( const [name, limit] of Object.entries( limits )) {
    assert.equal(( await flat( `zoomInLimit=${name}` )).zoomMin, limit, name )
  }

  printed.error.length = 0
  assert.equal(( await flat( 'zoomInLimit=century' )).zoomMin, 10 )
  assert.deepEqual( printed.error, ['Invalid timeframe: century'] )
})

test( 'a tag on an event decides instead of those of its note', async () => {
  const notes = {
    'A.md': `#timeline #space #war
      ${event({ 'start-date': '1', title: 'War', tags: 'war' })}
      ${event({ 'start-date': '2', title: 'Both', tags: 'war; #space' })}
      ${event({ 'start-date': '3', title: 'Without' })}`
  }
  assert.deepEqual( await shown( notes, ['tags=space', YEAR] ), ['2: Both', '3: Without'] )
  assert.deepEqual( await shown( notes, ['tags=peace|war', YEAR] ), ['1: War', '2: Both', '3: Without'] )
})

test( 'events of a note that Obsidian has not read yet are left out for now', {
  todo: 'BUG TL-3: the timeline is not drawn at all'
}, async () => {
  const notes = { 'New.md': { text: '', unread: true }, 'A.md': tagged( '#timeline' ) }
  assert.deepEqual( await shown( notes, ['tags=', YEAR] ), ['2000: A'] )
})

const HARMLESS = tagged( '#timeline', '2000' )
for ( const [what, broken] of Object.entries({
  'a date that is none': `#timeline ${event({ 'start-date': 'spring 1999' })}`,
  'an unknown color': `#timeline ${event({ 'start-date': '1999', color: 'blau' })}`,
  'two classes, as in the docs': `#timeline ${event({ 'start-date': '1999', classes: 'big red' })}`,
  'a number as description': {
    frontmatter: { tags: ['timeline'], startDate: 1999, description: 42, showOnTimeline: true }
  },
  'an empty entry in its tags': { frontmatter: { tags: ['timeline', null], startDate: 1999, showOnTimeline: true } },
  'a number in its tags': { frontmatter: { tags: ['timeline', 1999], startDate: 1999, showOnTimeline: true } },
})) {
  test( `an event with ${what} does not take the others with it`, {
    todo: 'BUG TL-3: the timeline is not drawn at all'
  }, async () => {
    const lines = await shown({ 'Broken.md': broken, 'Harmless.md': HARMLESS }, 'tags=' )
    assert.match( lines.at( -1 ), /^2000.*: Harmless$/ )
  })
}

test( 'an event without the month its format asks for does not take the others with it', {
  todo: 'BUG TL-3: the timeline is not drawn at all'
}, async () => {
  const notes = { 'Year.md': tagged( '#timeline', '1999' ), 'Day.md': tagged( '#timeline', '2000-2-3' ) }
  const lines = await shown( notes, ['tags=', 'dateFormat=DD.MM.YYYY'] )
  assert.equal( lines.at( -1 ), '3.2.2000: Day' )
})

test( 'notes are not read when their tags do not match', async () => {
  notices.length = 0
  const plugin = await start({ 'A.md': tagged( '#timeline #space' ), 'B.md': tagged( '#timeline #war' ) })
  const read = []
  const { cachedRead } = plugin.app.vault
  plugin.app.vault.cachedRead = ( file ) => {
    read.push( file.path )
    return cachedRead( file )
  }
  await draw( plugin, 'tags=space' )
  assert.deepEqual( read, ['A.md'] )
  assert.deepEqual( notices, [] )
})
