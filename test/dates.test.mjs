// Dates: how they are read, put in order, shown and placed on the horizontal timeline.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { printed } from './helpers.mjs'
import {
  buildTimelineDate, cleanDate, compareTimelineDates, formatDate, sortTimelineDates
} from '../build/test/utils.mjs'

const shown = ( date, format, year ) => {
  return cleanDate( date, 5, format, year ).readableDateString
}

/** Checks a point in time in the zone of the computer. Old dates are off by the seconds of its former local time. */
const isAt = ( date, year, month, day, hour ) => {
  const expected = new Date( 2000, 0, 1, hour )
  expected.setFullYear( year, month - 1, day )
  assert.ok( Math.abs( date - expected ) < 60_000, `${date} instead of ${expected}` )
}

test( 'missing parts of a date are filled up, all parts get the same length', () => {
  const normalized = ( date, digits ) => {
    return cleanDate( date, digits ).normalizedDateString
  }
  assert.equal( normalized( '1984' ), '01984-00001-00001-00001' )
  assert.equal( normalized( '2024-5' ), '02024-00005-00001-00001' )
  assert.equal( normalized( '2024-05-24' ), '02024-00005-00024-00001' )
  assert.equal( normalized( '2024-05-24-00' ), '02024-00005-00024-00000' )
  assert.equal( normalized( '-33-777' ), '-00033-00777-00001-00001' )
  assert.equal( normalized( '9991-3-477-9817', 4 ), '9991-0003-0477-9817' )
  assert.equal( normalized( '-4560000000', 10 ), '-4560000000-0000000001-0000000001-0000000001' )
  assert.equal( normalized( '123456', 3 ), '123456-001-001-001' )
})

test( 'a date is taken apart into numbers, with the months counted from 0', () => {
  const { year, month, day, hour, originalDateString, cleanedDateString } = cleanDate( '-0123-04-05-06' )
  assert.deepEqual( [year, month, day, hour], [-123, 3, 5, 6] )
  assert.equal( originalDateString, '-0123-04-05-06' )
  assert.equal( cleanedDateString, '-123-4-5-6' )
})

test( 'no date gives nothing instead of an error', () => {
  for ( const nothing of ['', null, undefined] ) {
    assert.equal( cleanDate( nothing ), null )
    assert.equal( buildTimelineDate( nothing ), null )
  }
})

test( 'a year from the properties may be a number', () => {
  assert.equal( cleanDate( 1984 ).normalizedDateString, '01984-00001-00001-00001' )
  assert.equal( shown( 1984, 'YYYY' ), '1984' )
  isAt( buildTimelineDate( 1984 ), 1984, 1, 1, 1 )
})

test( 'a negative year from the properties may be a number', () => {
  assert.equal( cleanDate( -44 ).year, -44 )
  assert.equal( cleanDate( -4560000000 ).year, -4560000000 )
  const year = { scale: 1000000000, unit: 'Mrd', locale: 'de-DE', precision: 2, absolute: true }
  assert.equal( shown( -4560000000, '', year ), '4,56 Mrd' )
})

test( 'parts given as 0 are not shown', () => {
  assert.equal( shown( '2300-00-00-00' ), '2300' )
  assert.equal( shown( '2300-02-00-00' ), '2300-2' )
  assert.equal( shown( '2024-05-24-00' ), '2024-5-24' )
  assert.equal( shown( '2024-05-24-13' ), '2024-5-24-13' )
  assert.equal( shown( '-44-03-15-00' ), '-44-3-15' )
  assert.equal( shown( '2024-05-00-07' ), '2024-5' ) // an hour without its day says nothing
})

test( 'parts that are missing are not shown', () => {
  assert.equal( shown( '1984' ), '1984' )
  assert.equal( shown( '2024-5' ), '2024-5' )
  assert.equal( shown( '2024-5-24' ), '2024-5-24' )
  assert.equal( shown( '-44' ), '-44' )
  assert.equal( shown( '2024-' ), '2024' )
})

test( 'a month of 0 in front of a day is still shown', () => {
  assert.notEqual( shown( '2300-00-05-00' ), '2300-5' )
})

test( 'dates are put in order part by part, also before year 0', () => {
  const sorted = [
    '-4560000000', '-500-12', '-500-12-24', '-44-3-15', '-44-11', '0', '1', '99-12-31', '1200', '1984-1-1', '1984-1-1-5',
    '1984-2', '1984-10', '2024', '12024'
  ].map(( date ) => {
    return cleanDate( date ).normalizedDateString
  })
  assert.deepEqual( sortTimelineDates( [...sorted].reverse(), true ), sorted )
  assert.deepEqual( sortTimelineDates( sorted, false ), [...sorted].reverse())
})

test( 'any two dates compare like their numbers, however they are padded', () => {
  let seed = 7
  const random = ( below ) => {
    seed = ( seed * 48271 ) % 2147483647
    return seed % below
  }
  for ( let i = 0; i < 2000; i++ ) {
    const [a, b] = [0, 1].map(() => {
      return [random( 7 ) - 3, random( 3 ), random( 3 ), random( 3 )]
    })
    const difference = a.map(( part, at ) => {
      return part - b[at]
    }).find( Boolean ) ?? 0
    const [dateA, dateB] = [a, b].map(( [year, ...parts], at ) => {
      const [first, ...others] = [Math.abs( year ), ...parts].map(( part ) => {
        return String( part ).padStart( at ? 1 : 1 + random( 4 ), '0' )
      })
      return [( year < 0 ? '-' : '' ) + first, ...others].join( '-' )
    })
    assert.equal( Math.sign( compareTimelineDates( dateA, dateB )), Math.sign( difference ), `${dateA} and ${dateB}` )
  }
})

test( 'years too long for a number keep their order', () => {
  const long = '9'.repeat( 20 )
  assert.ok( compareTimelineDates( `${long}8`, `${long}9` ) < 0 )
  assert.ok( compareTimelineDates( `-${long}8`, `-${long}9` ) > 0 )
  assert.equal( compareTimelineDates( '-0-1', '0-1' ), 0 )
})

test( 'dates of different length compare as if the rest was 0', () => {
  for ( const [short, long, expected] of [['2024', '2024-0-0', 0], ['2024-5-24-10', '2024-5-24-10-30', -1]] ) {
    assert.equal( compareTimelineDates( short, long ), expected )
    assert.equal( compareTimelineDates( long, short ), 0 - expected )
  }
})

test( 'the list of dates handed over is not changed', () => {
  const dates = ['2', '1']
  sortTimelineDates( dates, true )
  assert.deepEqual( dates, ['2', '1'] )
})

test( 'a date is placed on the horizontal timeline where it belongs', () => {
  isAt( buildTimelineDate( '2024-5-24-13' ), 2024, 5, 24, 13 )
  isAt( buildTimelineDate( '2024-02-29' ), 2024, 2, 29, 1 )
  isAt( buildTimelineDate( '1901' ), 1901, 1, 1, 1 )
  isAt( buildTimelineDate( '1900-12-31-23' ), 1900, 12, 31, 23 )
  isAt( buildTimelineDate( '1200-05-01' ), 1200, 5, 1, 1 )
  isAt( buildTimelineDate( '0050-06-07' ), 50, 6, 7, 1 )
  isAt( buildTimelineDate( '0-2-3' ), 0, 2, 3, 1 )
  isAt( buildTimelineDate( '-44-03-15' ), -44, 3, 15, 1 )
  isAt( buildTimelineDate( '-3000' ), -3000, 1, 1, 1 )
})

test( 'a date that does not exist between the years 0 and 1900 is reported and has no place', () => {
  printed.error.length = 0
  assert.equal( buildTimelineDate( '1200-13-1' ), null )
  assert.equal( buildTimelineDate( '1200-2-30' ), null )
  assert.match( printed.error[0], /Couldn't create a luxon date string/ )
  assert.equal( printed.error.length, 2 )
})

test( 'a year with month or day 0 is placed in that year', () => {
  for ( const date of ['2300-00-00-00', '-500-00-00-00'] ) {
    const year = parseInt( date )
    assert.ok( [null, year].includes( buildTimelineDate( date )?.getFullYear() ?? null ), date )
  }
  assert.ok( [undefined, 1].includes( buildTimelineDate( '2300-02-00-00' )?.getMonth()))
})

test( 'month or day 0 is the beginning of the year or month', () => {
  isAt( buildTimelineDate( '2300-00-00-00' ), 2300, 1, 1, 0 )
  isAt( buildTimelineDate( '2300-02-00-00' ), 2300, 2, 1, 0 )
  isAt( buildTimelineDate( '-500-00-00-00' ), -500, 1, 1, 0 )
  isAt( buildTimelineDate( '1200-00-00-00' ), 1200, 1, 1, 0 )
  isAt( buildTimelineDate( '1200-10-00' ), 1200, 10, 1, 1 )
  isAt( buildTimelineDate( '0-0-0' ), 0, 1, 1, 1 )
})

const FULL = '2024-1-10-12'

test( 'a date is shown in the format of the user', () => {
  assert.equal( shown( FULL, 'DD-MM-YYYY' ), '10-1-2024' )
  assert.equal( shown( FULL, 'DD-MM' ), '10-1' )
  assert.equal( shown( FULL, 'DD-MM-YYYY-HH' ), '10-1-2024-12' )
  assert.equal( shown( FULL, 'DDDD, MMM D YYYY' ), 'Wednesday, January 10th 2024' )
  assert.equal( shown( FULL, 'DDD M D, YYYY' ), 'Wed Jan 10th, 2024' )
  assert.equal( shown( FULL, 'DD/MM/YY @ H' ), '10/1/24 @ 12:00' )
  assert.equal( shown( FULL, 'The D day of MMM in the year YYYY' ), 'The 10th day of January in the year 2024' )
  assert.equal( shown( FULL, 'Monat MM, YYYY' ), 'Monat 1, 2024' )
  assert.equal( shown( '-44-3-15', 'D MMM YYYY' ), '15th March -44' )
  assert.equal( shown( '1984', 'YYYY' ), '1984' )
  assert.equal( shown( '2024-1-10', 'DD.MM.YYYY H' ), '10.1.2024 ' )
})

test( 'MM, DD and HH show the numbers as they were written', () => {
  assert.equal( shown( '2024-01-09-07', 'DD/MM/YY HH' ), '09/01/24 07' )
})

test( 'the names of month, day and hour do not need the zeros in front', () => {
  assert.equal( shown( '2024-01-09-07', 'DDDD, MMM D YYYY H' ), 'Tuesday, January 9th 2024 7:00' )
  assert.equal( shown( '2300-00-05', 'DD.MM.YYYY DDDD' ), '05.00.2300 ' ) // no weekday without a month
})

test( 'every month and every day of a month has its name', () => {
  const months = Array.from({ length: 12 }, ( _, i ) => {
    return formatDate( `2024-${i + 1}-1`, 'MMM M' )
  })
  assert.deepEqual( months, [
    'January Jan', 'February Feb', 'March Mar', 'April Apr', 'May May', 'June Jun', 'July Jul', 'August Aug',
    'September Sep', 'October Oct', 'November Nov', 'December Dec'
  ] )
  assert.equal( formatDate( '2024-13-1', 'MMM' ), '13' )

  const days = Array.from({ length: 31 }, ( _, i ) => {
    return formatDate( `2024-1-${i + 1}`, 'D' )
  })
  assert.deepEqual( days, [
    '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th', '13th', '14th', '15th', '16th',
    '17th', '18th', '19th', '20th', '21st', '22nd', '23rd', '24th', '25th', '26th', '27th', '28th', '29th', '30th', '31st'
  ] )

  const week = Array.from({ length: 7 }, ( _, i ) => {
    return formatDate( `2024-9-${i + 1}`, 'DDDD DDD' )
  })
  assert.deepEqual( week, [
    'Sunday Sun', 'Monday Mon', 'Tuesday Tue', 'Wednesday Wed', 'Thursday Thu', 'Friday Fri', 'Saturday Sat'
  ] )
})

test( 'the weekday is right in the first century', () => {
  assert.equal( formatDate( '79-8-24', 'DDDD' ), 'Thursday' )
})

test( 'a format that needs a missing part or is unknown is refused', () => {
  assert.throws(() => {
    formatDate( '1984', 'MM/YYYY' )
  }, /Invalid format: MM is missing in the date string/ )
  assert.throws(() => {
    formatDate( '2024-5', 'DDDD' )
  }, /Invalid format: DDDD is missing/ )
  assert.throws(() => {
    formatDate( 'spring', 'YYYY' )
  }, /Invalid date format/ )
})

test( 'long years are divided, shortened and written in the language of the user', () => {
  const year = -4560000000
  const show = ( options ) => {
    return shown( `${year}`, '', options )
  }
  assert.equal( show({ scale: 1e9, unit: 'Mrd', locale: 'de-DE', absolute: true }), '4,56 Mrd' )
  assert.equal( show({ scale: 1000, unit: 'Tsd', locale: 'de-DE', absolute: true }), '4.560.000 Tsd' )
  assert.equal( show({ scale: 1, locale: 'de-DE', absolute: true }), '4.560.000.000' )
  assert.equal( show({ scale: 1e9, unit: 'bn', locale: 'en-US' }), '-4.56 bn' )
  assert.equal( show({ scale: 7e8, locale: 'en-US' }), '-6.514' )
  assert.equal( show({ scale: 7e8, locale: 'en-US', precision: 1 }), '-6.5' )
  assert.equal( show({ scale: 7e8, locale: 'en-US', precision: 0 }), '-7' )
  assert.equal( shown( '-66000000-5-3', '', { scale: 1e6, unit: 'Ma', locale: 'en-US' }), '-66 Ma-5-3' )
})

test( 'long years are also shortened inside a format', () => {
  const year = { scale: 1e6, unit: 'Mio', locale: 'de-DE', absolute: true }
  assert.equal( shown( '-65500000-3', 'MMM, YYYY', year ), 'March, 65,5 Mio' )
  assert.equal( shown( '-65500000-3', 'YY', year ), '00' )
})

test( 'an unknown language or an impossible scale does not hide the year', () => {
  printed.warn.length = 0
  const unknown = { scale: 1e9, unit: 'Mrd', locale: 'not a language', precision: 1 }
  assert.match( shown( '-4560000000', '', unknown ), /^-4[.,]6 Mrd$/ )
  assert.match( printed.warn[0], /Invalid yearLocale 'not a language'/ )
  assert.equal( shown( '1984', '', { scale: 0 }), '1984' )
  assert.equal( shown( '1984', '', { scale: -5 }), '1984' )
  assert.equal( shown( '1984', '', { locale: 'en-US', precision: 999 }), '1,984' )
  assert.equal( shown( '1984', '', { locale: 'en-US', precision: -1, scale: 10 }), '198' )
})
