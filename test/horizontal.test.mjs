// The horizontal timeline: what is handed to vis-timeline, which draws it.
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { draw, event, printed, start } from './helpers.mjs'
import { drawn } from './stubs/vis-timeline.mjs'

/** The timeline of these events, drawn with `type=flat`. */
const timeline = async ( events, settings ) => {
  const plugin = await start({ 'Note.md': `#timeline ${events.join( '\n' )}` }, settings )
  const el = await draw( plugin, 'tags=', 'type=flat' )
  return Object.assign( drawn.at( -1 ), { el })
}
const items = ({ items: all }) => {
  return all.get()
}

/** The rules written into the page for colors of the user. */
const rules = () => {
  return document.styleSheets[2].cssRules
}
afterEach(() => {
  rules().length = 0
})

const isDay = ( date, year, month, day ) => {
  assert.deepEqual( [date.getFullYear(), date.getMonth() + 1, date.getDate()], [year, month, day] )
}

test( 'an event is handed over with its title, dates, type, class and note', async () => {
  const { container, el, items: all } = await timeline( [
    event({ 'start-date': '1986-2-19', 'end-date': '2001-3-23', title: 'Mir', type: 'range', classes: 'big round' }, 'Text' )
  ] )
  const [{ start: from, end, _event, ...item }] = all.get()
  isDay( from, 1986, 2, 19 )
  isDay( end, 2001, 3, 23 )
  assert.deepEqual( item, {
    id: 1, content: 'Mir', className: 'nid-01986-00002-00019-00001 big round', group: 1, path: '/Note.md', type: 'range',
    editable: false, selectable: true, limitSize: false, style: undefined, title: undefined
  })
  assert.equal( _event.body, 'Text' )
  assert.equal( container.className, 'timeline-vis' )
  assert.ok( el.firstChild === container )
  assert.equal( el.children.length, 1 )
})

test( 'an event is a box at its date unless it says otherwise', async () => {
  const [box, point, background] = items( await timeline( [
    event({ 'start-date': '2000-5-6' }),
    event({ 'start-date': '2001', type: 'point' }),
    event({ 'start-date': '2002', 'end-date': '2003', type: 'background' })
  ] ))
  assert.deepEqual( [box.type, point.type, background.type], ['box', 'point', 'background'] )
  assert.equal( box.content, 'Note' )
  assert.equal( +box.start, +box.end )
})

test( 'every event gets a number of its own, in the order of time', async () => {
  const all = items( await timeline( ['2002', '2000', '2001', '2000'].map(( year, at ) => {
    return event({ 'start-date': year, title: `${year} ${at}` })
  })))
  assert.deepEqual( all.map(({ id, content }) => {
    return `${id}: ${content}`
  }), ['1: 2000 3', '2: 2000 1', '3: 2001 2', '4: 2002 0'] )
})

test( 'events are put into the groups they name, groups keep the order in which they appear', async () => {
  const flat = await timeline( [
    event({ 'start-date': '2000', group: 'War' }), event({ 'start-date': '2001' }),
    event({ 'start-date': '2002', group: 'Space' }), event({ 'start-date': '2003', group: 'War' })
  ] )
  assert.deepEqual( flat.groups, [
    { content: '', id: 1, value: 1 }, { content: 'War', id: 2, value: 2 }, { content: 'Space', id: 3, value: 3 }
  ] )
  assert.deepEqual( items( flat ).map(({ group }) => {
    return group
  }), [2, 1, 3, 2] )

  const { groupOrder, groupOrderSwap, groupEditable } = flat.options
  const [, war, space] = flat.groups
  assert.ok( groupOrder( war, space ) < 0 )
  groupOrderSwap( war, space )
  assert.ok( groupOrder( war, space ) > 0 )
  assert.deepEqual( groupEditable, { order: true })
})

test( 'an arrow leads to the event with the date named', async () => {
  const { arrows } = await timeline( [
    event({ 'start-date': '2024-1-1-1', 'points-to': '2024-1-15-1' }),
    event({ 'start-date': '2024-1-15-1', 'points-to': '2024-1-30-1' }),
    event({ 'start-date': '2024-1-30-1', 'points-to': '1999' }),
  ] )
  assert.deepEqual( arrows, [{ id: 2, id_item_1: 1, id_item_2: 2 }, { id: 3, id_item_1: 2, id_item_2: 3 }] )
})

test( 'an arrow finds a year that is a number in the properties', {
  todo: 'BUG TL-28: the number 1984 is not the same as the text "1984"'
}, async () => {
  const plugin = await start({
    'A.md': { frontmatter: { tags: ['timeline'], startDate: 1983, pointsTo: 1984, showOnTimeline: true } },
    'B.md': `#timeline ${event({ 'start-date': '1984' })}`
  })
  await draw( plugin, 'tags=', 'type=flat' )
  assert.deepEqual( drawn.at( -1 ).arrows, [{ id: 2, id_item_1: 1, id_item_2: 2 }] )
})

test( 'an event is shown as a link to its note, or as text when the preview is switched off', async () => {
  const events = [event({ 'start-date': '2000', title: '&lt;b&gt;', path: 'Other#Part' })]
  const linked = await timeline( events )
  const show = ({ options, items: all }) => {
    return options.template( all.get( 1 )).outerHTML
  }
  assert.equal( show( linked ), '<a class="internal-link" href="Other#Part">&lt;b&gt;</a>' )
  assert.equal( show( await timeline( events, { notePreviewOnHover: false })), '<div>&lt;b&gt;</div>' )
})

test( 'one of the eight named colors becomes the class of the event', async () => {
  const [red, gray] = items( await timeline( [
    event({ 'start-date': '2000', color: 'red' }), event({ 'start-date': '2001', color: 'grey', classes: 'big' })
  ] ))
  assert.equal( red.className, 'red ' )
  assert.equal( gray.className, 'gray big' )
  assert.equal( rules().length, 0 )
})

test( 'any other color gets rules for all forms of an event, behind those of the plugin', async () => {
  rules().push( '.vis-item {}' )
  const [item] = items( await timeline( [event({ 'start-date': '2000', color: '#96F613' })] ))
  assert.match( item.className, /^nid-[\w-]+ $/ )

  const name = `.${item.className.trim()}`
  const look = ( background ) => {
    return `{ filter: none; background-color: ${background}; border-color: #96f613; }`
  }
  const written = rules().map(( rule ) => {
    return rule.trim()
  })
  assert.ok( written.includes( `.vis-item${name} ${look( '#a1ff274d' )}` ))
  assert.ok( written.includes( `.vis-item${name}:hover ${look( '#a1ff2773' )}` ))
  for ( const form of ['background', 'box', 'point', 'range', 'line', 'dot'] ) {
    assert.ok( written.includes( `.vis-item.vis-${form}${name} ${look( '#a1ff274d' )}` ), form )
    assert.ok( written.includes( `.vis-item.vis-${form}.vis-selected${name} ${look( '#a1ff2773' )}` ), form )
  }
  assert.equal( written[0], '.vis-item {}' )
})

test( 'two events at the same time keep their own colors', {
  todo: 'BUG TL-18: the color belongs to the date, both get that of the second'
}, async () => {
  const [one, two] = items( await timeline( [
    event({ 'start-date': '2000', color: '#96F613' }), event({ 'start-date': '2000', color: '#0000ff' })
  ] ))
  assert.notEqual( one.className, two.className )
})

test( 'drawing a timeline again does not add its colors once more', {
  todo: 'BUG TL-12: 24 rules for each color are added every time and stay until Obsidian is closed'
}, async () => {
  const plugin = await start({ 'A.md': `#timeline ${event({ 'start-date': '2000', color: '#96F613' })}` })
  await draw( plugin, 'tags=', 'type=flat' )
  const once = rules().length
  await draw( plugin, 'tags=', 'type=flat' )
  assert.equal( rules().length, once )
})

test( 'a page with fewer style sheets still gets a timeline with colors', {
  todo: 'BUG TL-12: the rules are written into the third sheet of the page, whatever it is'
}, async () => {
  const sheets = document.styleSheets
  document.styleSheets = sheets.slice( 0, 2 )
  try {
    assert.equal( items( await timeline( [event({ 'start-date': '2000', color: '#96F613' })] )).length, 1 )
  } finally {
    document.styleSheets = sheets
  }
})

test( 'an event is highlighted in its color under the mouse, as long as the mouse is there', async () => {
  const flat = await timeline( [event({ 'start-date': '2000', color: 'blue' }), event({ 'start-date': '2001' })] )
  const highlight = () => {
    return document.documentElement.style.getPropertyValue( '--hoverHighlightColor' )
  }
  flat.listeners.itemover({ item: 1 })
  assert.equal( flat.items.get( 1 ).className, 'blue  runtime-hover' )
  assert.equal( flat.items.get( 2 ).className, 'nid-02001-00001-00001-00001 ' )
  assert.equal( highlight(), 'blue' )
  flat.listeners.itemout({ item: 1 })
  assert.equal( flat.items.get( 1 ).className, 'blue ' )
  assert.equal( flat.items.get( 1 ).content, 'Note' )
})

test( 'events that have no place on the timeline are reported and left out', async () => {
  printed.warn.length = 0
  const all = items( await timeline( [
    event({ 'start-date': '1200-13-1', title: 'no 13th month before 1900' }),
    event({ 'start-date': '-4560000000', title: 'before the calendar of JavaScript' }),
    event({ 'start-date': '2000' })
  ] ))
  assert.deepEqual( all.map(({ content }) => {
    return content
  }), ['Note'] )
  assert.match( printed.warn.join(), /Invalid end date.*Couldn't build the starting timeline date/s )
})
