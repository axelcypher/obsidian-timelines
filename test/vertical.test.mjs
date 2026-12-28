// The vertical timeline: its places, time spans, folding and colors.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { event, start } from './helpers.mjs'
import { layout } from './stubs/page.mjs'

/** An event in this year, or a time span with a second year. */
const at = ( from, to, attributes = {}, text = '' ) => {
  const span = to ? { 'end-date': to, type: 'range' } : {}
  return event({ 'start-date': from, ...span, title: `in ${from}`, ...attributes }, text )
}

let block
const timeline = async ( events, { settings, lines = ['dateFormat=YYYY'] } = {}) => {
  block = document.createElement( 'div' )
  const plugin = await start({ 'A.md': `#timeline ${events.join( '\n' )}` }, settings )
  await plugin.added.blocks['ob-timeline']( ['tags=', ...lines].join( '\n' ), block )
  return block
}

const boxes = () => {
  return block.querySelectorAll( '.timeline-container' )
}

/** The places from top to bottom: ends of time spans in brackets, one dot for each step they are moved in. */
const places = () => {
  return boxes().filter(( box ) => {
    return box.style.display !== 'none'
  }).map(( box ) => {
    const date = box.querySelector( 'h2' ).textContent
    const indent = box.style.getPropertyValue( '--timeline-indent' )
    assert.match( indent, /^\d+$/ ) // the style sheet needs it everywhere
    return '.'.repeat( indent ) + ( box.classList.contains( 'timeline-tail' ) ? `(${date})` : date )
  }).join( ' ' )
}

const boxOf = ( year ) => {
  return boxes().find(( box ) => {
    return box.getAttribute( 'timeline-date' ).startsWith( String( year ).padStart( 5, '0' ))
  })
}
const span = ( box ) => {
  return box.style.getPropertyValue( '--timeline-span-length' )
}

beforeEach(() => {
  // Every place is 100 pixels high, its heading sits 30 pixels below its upper edge.
  layout.top = ( element ) => {
    const visible = boxes().filter(( box ) => {
      return box.style.display !== 'none'
    })
    const box = visible.find(( each ) => {
      return each.contains( element )
    })
    return visible.indexOf( box ) * 100 + ( element === box ? 0 : 30 )
  }
})

test( 'the dates stand on the left and on the right in turn, from old to new', async () => {
  await timeline( [at( '2020' ), at( '-44' ), at( '1969' )] )
  assert.equal( places(), '-44 1969 2020' )
  assert.deepEqual( boxes().map(( box ) => {
    return [box.className, box.querySelector( 'h2' ).getAttribute( 'style' )]
  }), [
    ['timeline-container timeline-left', 'text-align: left;'],
    ['timeline-container timeline-right', 'text-align: right;'],
    ['timeline-container timeline-left', 'text-align: left;'],
  ] )
  assert.equal( block.children.length, 1 )
  assert.equal( block.firstChild.className, 'timeline' )
})

test( 'the dates stand from new to old when the settings say so', async () => {
  await timeline( [at( '1969' ), at( '2020' ), at( '-44' )], { settings: { sortDirection: false } })
  assert.equal( places(), '2020 1969 -44' )
})

test( 'a time span has a place for its start and one for its end, with what happened in between moved in', async () => {
  await timeline( [at( '2000', '2010' ), at( '2005' ), at( '2020' )] )
  assert.equal( places(), '2000 .2005 (2010) 2020' )
  assert.ok( boxOf( 2000 ).classList.contains( 'timeline-head' ))
  assert.ok( !boxOf( 2005 ).classList.contains( 'timeline-head' ))
  assert.equal( boxOf( 2010 ).className, 'timeline-container timeline-left timeline-tail' )
  assert.equal( boxOf( 2010 ).querySelector( 'h2' ).getAttribute( 'style' ), 'text-align: left;' )
  assert.equal( boxOf( 2010 ).querySelectorAll( '.timeline-card' ).length, 0 )

  await timeline( [at( '2000', '2010', { type: 'background' }), at( '2010' ), at( '2011' )] )
  assert.equal( places(), '2000 .2010 (2010) 2011' ) // the last year still belongs to it
})

test( 'time spans inside of others and across their ends keep the order of time', async () => {
  await timeline( [at( '2000', '2020' ), at( '2005', '2010' ), at( '2007' ), at( '2015' ), at( '2030' )] )
  assert.equal( places(), '2000 .2005 ..2007 .(2010) .2015 (2020) 2030' )

  await timeline( [at( '2000', '2010' ), at( '2005', '2015' ), at( '2012' )] )
  assert.equal( places(), '2000 .2005 (2010) .2012 .(2015)' )
})

test( 'any mix of time spans keeps the order of time', async () => {
  let seed = 3
  const random = ( below ) => {
    seed = ( seed * 48271 ) % 2147483647
    return seed % below
  }
  for ( let i = 0; i < 60; i++ ) {
    const years = Array.from({ length: 12 }, ( _, year ) => {
      return 2000 + year
    }).filter(() => {
      return random( 3 ) > 0
    })
    await timeline( years.map(( year ) => {
      return random( 2 ) ? at( `${year}`, `${year + 1 + random( 12 )}` ) : at( `${year}` )
    }))
    const dates = boxes().map(( box ) => {
      return box.getAttribute( 'timeline-date' )
    })
    assert.deepEqual( dates, [...dates].sort())
  }
})

test( 'time spans before year 0 run from the larger to the smaller number', async () => {
  await timeline( [at( '-500', '-300' ), at( '-400' ), at( '-100', '200' )] )
  assert.equal( places(), '-500 .-400 (-300) -100 (200)' )
})

test( 'only a time span has an end: not a box, a point or one that ends before it starts', async () => {
  await timeline( [
    at( '2000', '2010', { type: 'box' }), at( '2001', '2010', { type: 'point' }), at( '2002', '1990' ),
    event({ 'start-date': '2003', 'end-date': '2010' })
  ] )
  assert.equal( places(), '2000 2001 2002 2003' )
})

test( 'time spans run from new to old as well', async () => {
  const settings = { sortDirection: false }
  await timeline( [at( '1914', '1918' ), at( '1939', '1945' ), at( '1942' ), at( '2024' )], { settings })
  assert.deepEqual( places().match( /\d+/g ), ['2024', '1945', '1942', '1939', '1918', '1914'] )
})

test( 'from new to old a time span is folded with all that is in it, its bar keeps its length', async () => {
  const settings = { sortDirection: false }
  await timeline( [at( '2000', '2010' ), at( '2005', '2008' ), at( '2020' )], { settings })
  assert.equal( places(), '2020 (2010) .(2008) .2005 2000' )
  assert.ok( boxes()[0].classList.contains( 'timeline-left' ))
  assert.equal( span( boxOf( 2000 )), '300px' )
  boxOf( 2005 ).click()
  assert.equal( places(), '2020 (2010) .2005 to 2008 2000' )
  assert.equal( span( boxOf( 2005 )), '0px' )
  assert.equal( span( boxOf( 2000 )), '200px' )
  boxOf( 2000 ).click()
  assert.equal( places(), '2020 2000 to 2010' )
  assert.equal( span( boxOf( 2000 )), '0px' )
})

test( 'three time spans with the same start end in the order of time', async () => {
  await timeline( [at( '2000', '2007' ), at( '2000', '2005' ), at( '2000', '2010' )] )
  assert.equal( places(), '2000 (2005) (2007) (2010)' )
  assert.equal( boxOf( 2000 ).querySelectorAll( '.timeline-card' ).length, 3 )
})

test( 'time spans with the same start keep the order of time inside another one', {
  todo: 'BUG TL-25: the first ones are moved, not the earlier ones'
}, async () => {
  await timeline( [at( '2002', '2003' ), at( '2002', '2004' ), at( '2001', '2005' )] )
  assert.deepEqual( places().match( /\d+/g ), ['2001', '2002', '2003', '2004', '2005'] )
})

test( 'time spans with the same start are folded up to the last end', {
  todo: 'BUG TL-25: the end that comes last in the note counts, a later one stays visible'
}, async () => {
  await timeline( [at( '2000', '2007' ), at( '2000', '2005' ), at( '2000', '2010' )] )
  boxOf( 2000 ).click()
  assert.equal( places(), '2000 to 2010' )
})

test( 'a click folds the texts of a date and unfolds them again', async () => {
  await timeline( [at( '2000', null, {}, 'One' ), at( '2000', null, {}, 'Two' ), at( '2001', null, {}, 'Other' )] )
  const texts = () => {
    return block.querySelectorAll( 'p' ).map(( p ) => {
      return `${p.textContent} ${p.style.display}`.trim()
    })
  }
  assert.deepEqual( texts(), ['Two', 'One', 'Other'] )
  assert.ok( boxOf( 2000 ).click().defaultPrevented )
  assert.deepEqual( texts(), ['Two none', 'One none', 'Other'] )
  assert.equal( boxOf( 2000 ).getAttribute( 'collapsed' ), 'true' )
  assert.equal( places(), '2000 2001' )
  boxOf( 2000 ).click()
  assert.deepEqual( texts(), ['Two block', 'One block', 'Other'] )
  assert.equal( boxOf( 2000 ).getAttribute( 'collapsed' ), 'false' )
})

test( 'a click folds a time span with all that is in it', async () => {
  await timeline( [at( '2000', '2010' ), at( '2005' ), at( '2020' )] )
  boxOf( 2000 ).click()
  assert.equal( places(), '2000 to 2010 2020' )
  boxOf( 2000 ).click()
  assert.equal( places(), '2000 .2005 (2010) 2020' )

  await timeline( [at( '2000', '2010' ), at( '2000', '2005' ), at( '2020' )] )
  assert.equal( places(), '2000 (2005) (2010) 2020' )
  boxOf( 2000 ).click()
  assert.equal( places(), '2000 to 2010 2020' )
})

test( 'a time span folded inside of another one stays folded', {
  todo: 'BUG TL-26: unfolding the outer one shows its contents again, under the heading of the folded one'
}, async () => {
  await timeline( [at( '2000', '2020' ), at( '2005', '2010' ), at( '2007' )] )
  boxOf( 2005 ).click()
  boxOf( 2000 ).click()
  boxOf( 2000 ).click()
  assert.equal( places(), '2000 .2005 to 2010 (2020)' )
})

test( 'the bar of a time span reaches from its start to its end, also after folding what is in it', async () => {
  await timeline( [at( '2000', '2020' ), at( '2005', '2010' ), at( '2007' ), at( '2030' )] )
  assert.equal( span( boxOf( 2000 )), '400px' )
  assert.equal( span( boxOf( 2020 )), '400px' )
  assert.equal( span( boxOf( 2005 )), '200px' )
  assert.equal( span( boxOf( 2007 )), '' )

  boxOf( 2005 ).click()
  assert.equal( span( boxOf( 2000 )), '200px' )
  boxOf( 2005 ).click()
  assert.equal( span( boxOf( 2000 )), '400px' )
  assert.equal( span( boxOf( 2005 )), '200px' )

  boxOf( 2000 ).click()
  const { top } = layout
  layout.top = ( element ) => {
    return top( element ) * 2 // the window became narrower
  }
  boxOf( 2000 ).click()
  assert.equal( span( boxOf( 2000 )), '800px' )
  assert.equal( span( boxOf( 2005 )), '400px' )
})

test( 'the era stands behind both dates', async () => {
  await timeline( [at( '100', '200', { era: 'AC' })] )
  assert.equal( places(), '100 AC (200 AC)' )
  boxOf( 100 ).click()
  assert.equal( places(), '100 AC to 200 AC' )
})

test( 'two events with different eras both show their own', {
  todo: 'BUG TL-27: the date carries the era of one of them only'
}, async () => {
  await timeline( [at( '100', null, { era: 'Old' }), at( '100', null, { era: 'New' })] )
  assert.match( block.textContent, /Old/ )
  assert.match( block.textContent, /New/ )
})

test( 'one of the eight named colors becomes a class of the card, grey is the same as gray', async () => {
  for ( const color of ['orange', 'blue', 'green', 'red', 'purple', 'yellow', 'pink', 'gray', 'grey'] ) {
    await timeline( [at( '2000', null, { color })] )
    assert.equal( block.querySelector( '.timeline-card' ).className, `timeline-card ${color.replace( 'grey', 'gray' )}` )
  }
})

test( 'any other color can be seen on its card', {
  todo: 'BUG TL-12: the rules are only written for horizontal timelines'
}, async () => {
  await timeline( [at( '2000', null, { color: '#96F613' })] )
  const card = block.querySelector( '.timeline-card' )
  const own = document.styleSheets.flatMap(({ cssRules }) => {
    return cssRules
  }).filter(( rule ) => {
    return rule.startsWith( '.timeline-card' )
  })
  assert.match( [card.getAttribute( 'style' ), ...own].join( ' ' ), /#96f613/i )
})

test( 'no rules are written for events without a color of their own', async () => {
  const before = document.styleSheets[2].cssRules.length
  await timeline( [at( '2000' ), at( '2001', null, { color: 'red' })] )
  assert.equal( document.styleSheets[2].cssRules.length, before )
})
