// Events of a note: as HTML in its text or as its properties.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { draw, event, printed, read, start } from './helpers.mjs'
import { notices } from './stubs/obsidian.mjs'

const YEAR = 'dateFormat=YYYY'

const timeline = async ( notes, settings ) => {
  return draw( await start( notes, settings ), 'tags=', YEAR )
}
const shown = async ( notes, settings ) => {
  return read( await timeline( notes, settings ))
}

/** A note that is an event itself, by its properties. */
const properties = ( frontmatter, text ) => {
  return { frontmatter: { tags: ['timeline'], showOnTimeline: true, ...frontmatter }, text }
}

/** What a card shows. */
const card = ( el ) => {
  const link = el.querySelector( 'a' )
  assert.equal( link.className, 'internal-link' ) // makes Obsidian open the note
  return {
    title: link.textContent,
    link: link.getAttribute( 'href' ),
    text: el.querySelector( 'p' )?.textContent,
    image: el.querySelector( '.thumb' )?.getAttribute( 'style' ).match( /^background-image: url\((["']?)(.*)\1\);$/ )[2],
  }
}

test( 'an event in the text brings its title, link, text, image and era', async () => {
  const el = await timeline({
    'A.md': `#timeline ${event({
      title: 'Moon landing', 'start-date': '1969-7-20', path: 'Space/Apollo 11#Landing', era: 'AD', classes: 'big',
      img: 'https://example.test/moon.jpg',
    }, '\n  One small step\n' )}`
  })
  assert.deepEqual( card( el ), {
    title: 'Moon landing',
    link: 'Space/Apollo 11#Landing',
    text: 'One small step',
    image: 'https://example.test/moon.jpg'
  })
  assert.deepEqual( read( el ), ['1969 AD: Moon landing'] )
  assert.ok( el.querySelector( '.timeline-card' ).classList.contains( 'big' ))
})

test( 'a description is shown instead of the text of the event', async () => {
  const el = await timeline({ 'A.md': `#timeline ${event({ 'start-date': '1', description: 'Short' }, 'Long' )}` })
  assert.equal( card( el ).text, 'Short' )
})

test( 'without title and path the event is called like its note and leads there', async () => {
  const el = await timeline({ 'History/Fall of Rome.md': `#timeline ${event({ 'start-date': '476' })}` })
  assert.deepEqual( card( el ), {
    title: 'Fall of Rome', link: 'History/Fall of Rome.md', text: undefined, image: undefined
  })
})

test( 'only the ending of the file is left out of the title', async () => {
  assert.deepEqual( await shown({ 'README.md explained.md': `#timeline ${event({ 'start-date': '1' })}` }),
    ['1: README.md explained'] )
})

test( 'titles and texts are shown as they are, never as HTML', async () => {
  const el = await timeline({
    'A.md': `#timeline ${event({ 'start-date': '1', title: '&lt;img src=x&gt; &amp; more' }, 'a &lt;b&gt; c' )}`
  })
  assert.equal( card( el ).title, '<img src=x> & more' )
  assert.equal( card( el ).text, 'a <b> c' )
  assert.equal( el.querySelectorAll( 'img' ).length, 0 )
})

test( 'a note is an event by its properties, with either way to write the keys', async () => {
  const el = await timeline({
    'A.md': properties({
      'start-date': '2010-06-04', 'end-date': '2020-01-12', title: 'A time range', description: 'A note', type: 'range',
      era: 'AD', path: 'Other', img: 'https://example.test/a.png'
    })
  })
  assert.deepEqual( read( el ), ['2010 AD: A time range', '2020 AD'] )
  assert.deepEqual( card( el ), {
    title: 'A time range', link: 'Other', text: 'A note', image: 'https://example.test/a.png'
  })
  const numbers = { startDate: 2010, endDate: 2020, type: 'range' }
  assert.deepEqual( await shown({ 'B.md': properties( numbers ) }), ['2010: B', '2020'] )
})

test( 'long years can be shortened in the properties, with either way to write the keys', async () => {
  const lines = async ( frontmatter ) => {
    const plugin = await start({ 'A.md': properties({ startDate: '-4560700000', ...frontmatter }) })
    return read( await draw( plugin, 'tags=', YEAR, 'yearUnit=years' ))
  }
  assert.deepEqual( await lines({
    'year-scale': 1000000000, 'year-unit': 'Mrd', 'year-locale': 'de-DE', 'year-precision': 1, 'year-absolute': true
  }), ['4,6 Mrd: A'] )
  assert.deepEqual( await lines({
    yearScale: 1000000, yearUnit: 'Mio', yearLocale: 'de-DE', yearPrecision: 0, yearAbsolute: 'True'
  }), ['4.561 Mio: A'] )
  assert.deepEqual( await lines({ yearLocale: 'en-US', yearScale: 'many', yearUnit: null }), ['-4,560,700,000 years: A'] )
})

test( 'the keys for dates and title come from the settings, the first one filled counts', async () => {
  const settings = {
    frontMatterKeys: { startDateKey: ['born', 'fc-date'], endDateKey: ['died'], titleKey: ['full-name', 'alias'] }
  }
  const notes = {
    'A.md': properties({ born: '1879', died: '1955', alias: 'Albert', type: 'range' }),
    'B.md': properties({ born: '', 'fc-date': '1867', 'full-name': 'Marie', alias: 'M.' }),
    'C.md': properties({ startDate: '1900', born: '1800' }),
  }
  assert.deepEqual( await shown( notes, settings ), ['1867: Marie', '1879: Albert', '1900: C', '1955'] )
})

test( 'a note with a start date in its properties is an event, as in the docs', async () => {
  const frontmatter = {
    'start-date': '2010-06-34', 'end-date': '2020-01-12', title: 'A Time Range', description: 'A note', type: 'range',
    color: 'blue', tags: ['timeline', 'history']
  }
  assert.deepEqual( await shown({ 'A.md': { frontmatter } }), ['2010: A Time Range', '2020'] )
})

test( 'showOnTimeline: false keeps a note off the timeline', async () => {
  const hidden = properties({ startDate: '1999', showOnTimeline: false }, event({ 'start-date': '2000' }))
  assert.deepEqual( await shown({ 'A.md': hidden }), ['2000: A'] )
})

test( 'events in the text go before the properties, unless showOnTimeline is set', async () => {
  const text = event({ 'start-date': '2000', title: 'Text' })
  const frontmatter = { tags: ['timeline'], startDate: '1999', title: 'Properties' }
  assert.deepEqual( await shown({ 'A.md': { frontmatter, text } }), ['2000: Text'] )
  assert.deepEqual( await shown({ 'A.md': properties( frontmatter, text ) }), ['1999: Properties', '2000: Text'] )
  frontmatter.startDate = '2000'
  assert.deepEqual( await shown({ 'A.md': properties( frontmatter, text ) }), ['2000: Properties, Text'] )
})

for ( const [how, frontmatter, text] of [
  ['the tag for timelines stands in the text', { tags: ['history'] }, '#timeline'],
  ['its tag is one below the tag for timelines', { tags: ['timeline/history'] }],
  ['its tags are written as one text', { tags: 'timeline, history' }],
] ) {
  test( `a note that is an event is found when ${how}`, async () => {
    assert.deepEqual( await shown({ 'A.md': properties({ startDate: '2000', ...frontmatter }, text ) }), ['2000: A'] )
  })
}

test( 'a note that should be an event but has no date is named to the user', async () => {
  notices.length = 0
  assert.deepEqual( await shown({ 'A.md': properties({}), 'B.md': `#timeline ${event({ title: 'No date' })}` }), [] )
  assert.deepEqual( notices, ['No date found for A.md', 'No date found for B.md'] )
})

test( 'other notes with properties are passed over in silence', async () => {
  notices.length = 0
  const notes = { 'A.md': { frontmatter: { tags: ['timeline'], author: 'me' }, text: event({ 'start-date': '1' }) } }
  assert.deepEqual( await shown( notes ), ['1: A'] )
  assert.deepEqual( notices, [] )
})

test( 'an example in a code block is no event', async () => {
  const text = `#timeline\n\n\`\`\`html\n${event({ 'start-date': '1', title: 'Example' })}\n\`\`\`\n`
  assert.deepEqual( await shown({ 'A.md': text + event({ 'start-date': '2' }) }), ['2: A'] )
})

test( 'an example is left out in every kind of code, the events around it stay', async () => {
  const example = event({ 'start-date': '1', title: 'Example' })
  const real = event({ 'start-date': '2' })
  for ( const code of [
    `~~~\n${example}\n~~~`, `\`\`\`\`\n\`\`\`\n${example}\n\`\`\`\n\`\`\`\``, `> \`\`\`html\n> ${example}\n> \`\`\``,
    `- \`\`\`\n  ${example}\n  \`\`\``, `Write \`${example}\` or \`\`${example}\`\`.`, '- ```\n  code\n  ```'
  ] ) {
    const text = `#timeline\n\n${code}\n\n${real}\n\n\`\`\`js\ncode\n\`\`\`\n`
    assert.deepEqual( await shown({ 'A.md': text }), ['2: A'], code )
  }
})

test( 'code in the text of an event stays', async () => {
  const el = await timeline({ 'A.md': `#timeline ${event({ 'start-date': '1' }, 'Run `make` first' )}` })
  assert.equal( card( el ).text, 'Run `make` first' )
})

test( 'the year 0 as a number in the properties is a date', async () => {
  const notes = {
    'A.md': { frontmatter: { tags: ['timeline'], 'start-date': 0 } },
    'B.md': { frontmatter: { tags: ['timeline'], startDate: -5, endDate: 0, type: 'range' } },
  }
  assert.deepEqual( await shown( notes ), ['-5: B', '0: A', '0'] )
})

test( 'an image of the vault is shown, a missing one is left out', async () => {
  const image = async ( img ) => {
    return card( await timeline({ 'pics/a moon.png': '', 'A.md': `#timeline ${event({ 'start-date': '1', img })}` })).image
  }
  assert.equal( await image( 'pics/a moon.png' ), 'app://vault/pics/a%20moon.png?1' )
  assert.equal( await image( '/pics//a moon.png' ), 'app://vault/pics/a%20moon.png?1' )
  assert.equal( await image( 'pics/mars.png' ), undefined )
})

test( 'an image with parentheses in its name or an address with http is shown', async () => {
  const style = async ( img ) => {
    const el = await timeline({ 'moon (1).png': '', 'A.md': `#timeline ${event({ 'start-date': '1', img })}` })
    return el.querySelector( '.thumb' )?.getAttribute( 'style' ) ?? ''
  }
  assert.match( await style( 'http://example.test/a.png' ), /http:\/\/example\.test\/a\.png/ )
  assert.match( await style( 'moon (1).png' ), /url\((["']).*\(1\)\.png\?1\1\)|url\([^()]+\)/ )
})

test( 'events of the same time share one place, the later note first', async () => {
  const notes = Object.fromEntries( ['A', 'B', 'C'].map(( name ) => {
    return [`${name}.md`, `#timeline ${event({ 'start-date': name === 'C' ? '2000-01-01' : '2000' })}`]
  }))
  assert.deepEqual( await shown( notes ), ['2000: C, B, A'] )
  assert.deepEqual( await shown( notes, { sortDirection: false }), ['2000: A, B, C'] )
})

test( 'a skipped event is reported in the console', async () => {
  printed.warn.length = 0
  const both = { frontmatter: { tags: ['timeline'], startDate: '1' }, text: event({ 'start-date': '2' }) }
  assert.deepEqual( await shown({ 'A.md': both, 'B.md': `#timeline ${event({})}` }), ['2: A'] )
  assert.match( printed.warn[0], /does not contain 'showOnTimeline'/ )
  assert.match( printed.warn[1], /malformed eventData, skipping event in file: B\.md/ )
})
