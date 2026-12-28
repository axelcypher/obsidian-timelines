import { sortAndRenderNestedEvents } from '.'
import { AllNotesData, CardContainer, DivWithCalcFunc } from '../types'
import {
  compareTimelineDates,
  createInternalLinkOnNoteCard,
  handleColor,
  imageStyle,
} from '../utils'

/**
   * Build a vertical timeline
   *
   * @param timeline - the timeline html element
   * @param timelineNotes - notes which have our timeline tags
   * @param timelineDates - dates we parsed from event data, from old to new
   * @param el - the element to append the timeline to
   * @param newestFirst - whether to show the timeline from new to old
   */
export async function buildVerticalTimeline(
  timeline: HTMLElement,
  timelineNotes: AllNotesData,
  timelineDates: string[],
  el: HTMLElement,
  newestFirst: boolean = false
) {
  let eventCount = 0
  // Build the timeline html element
  for ( const date of timelineDates ) {
    if ( !timelineNotes[date] ) {
      continue
    }

    const placeFromTop = newestFirst ? timelineDates.length - 1 - eventCount : eventCount
    const align = placeFromTop % 2 === 0 ? 'left' : 'right'
    const noteEvent: CardContainer = timelineNotes[date][0]
    const {
      startDate: {
        readableDateString,
        normalizedDateString: normalizedStartDate,
      },
    } = noteEvent

    const datedTo: string[] = []

    const eras = [...new Set( timelineNotes[date].map(( note ) => {
      return note.era
    }).filter( Boolean ))].join( ' / ' )
    const startDateFormatted = readableDateString + ( eras ? ` ${eras}` : '' )
    datedTo.push( startDateFormatted )

    const noteDivs: HTMLDivElement[] = []
    const containerDiv = timeline.createDiv(
      { cls: ['timeline-container', `timeline-${align}`] },
      ( div ) => {
        div.style.setProperty( '--timeline-indent', '0' )
        div.setAttribute( 'timeline-date', normalizedStartDate )
        div.setAttribute( 'collapsed', 'false' )
      }
    )

    noteDivs.push( containerDiv )

    const eventsDiv = containerDiv.createDiv({
      cls: 'timeline-event-list',
      attr: { style: 'display: block' }
    })

    containerDiv.createEl( 'h2', {
      attr: { style: `text-align: ${align};` },
      text: startDateFormatted
    })

    // the ends are placed from the first to the last
    const notesByEnd = [...timelineNotes[date]].sort(( a, b ) => {
      return compareTimelineDates( a.endDate.normalizedDateString, b.endDate.normalizedDateString )
    })
    for ( const rawNote of notesByEnd ) {
      // for confirmation of types
      const note: CardContainer = rawNote
      const {
        endDate: endDateObject,
        era,
        startDate: startDateObject,
        type,
      } = note

      const normalizedStartDate = startDateObject.normalizedDateString
      const {
        readableDateString,
        normalizedDateString: normalizedEndDate,
        originalDateString: end,
      } = endDateObject
      
      const startDate: string = normalizedStartDate
      let endDate: string = normalizedEndDate

      if ( !normalizedStartDate ) {
        console.error( "Couldn't build a start date for timeline on vertical timeline" )
        continue
      }

      if ( !end ) {
        endDate = ''
      }

      // skip events that are of type 'box' or 'point', or if the endDate is invalid
      if ( ['box', 'point'].includes( type ) || compareTimelineDates( endDate, startDate ) < 0 || !noteDivs ) {
        continue
      }

      if ( !containerDiv.classList.contains( 'timeline-head' )) {
        containerDiv.classList.add( 'timeline-head' )
      }

      const endDateFormatted = readableDateString + ( era ? ` ${era}` : '' )
      const lastNormalizedDateOnTimeline = noteDivs[noteDivs.length - 1].getAttribute( 'timeline-date' )
      if ( !lastNormalizedDateOnTimeline ) {
        console.error( "There's no last timeline date" )
        continue // change to break?
      }

      if ( !datedTo[1] || compareTimelineDates( endDate, lastNormalizedDateOnTimeline ) > 0 ) {
        datedTo[1] = `${datedTo[0]} to ${endDateFormatted}`
      }

      const noteDiv = timeline.createDiv(
        { cls: ['timeline-container', `timeline-${align}`, 'timeline-tail'] },
        ( div ) => {
          div.style.setProperty( '--timeline-indent', '0' )
          div.setAttribute( 'timeline-date', normalizedEndDate )
        }
      )

      noteDiv.createEl( 'h2', {
        attr: { style: `text-align: ${align};` },
        text: endDateFormatted
      })

      noteDivs.push( noteDiv )

      for ( let i = noteDivs.length - 2; i >= 0; i-- ) {
        const timelineDate = noteDivs[i].getAttribute( 'timeline-date' )
        if ( timelineDate && compareTimelineDates( timelineDate, endDate ) > 0 ) {
          noteDivs[i].before( noteDiv )
        }
      }

      /* 
       * The CSS 'timeline-timespan-length' determines both the length of the event 
       * timeline widget on the timeline, and the length of the vertical segment that
       * spans between the displayed dates. If this value is not recalculated then these
       * elements will not be responsive to layout changes.
       */
      ( noteDiv as DivWithCalcFunc ).calcLength = () => {
        if ( noteDiv.style.display === 'none' ) {
          // folded, there is no end to reach
          containerDiv.style.setProperty( '--timeline-span-length', '0px' )
          return
        }

        const axisMin = containerDiv.getBoundingClientRect().top
        const axisMax = noteDiv.getBoundingClientRect().top
        // the line from the end leads to the date, or from above to the cards on top of it
        const spanStart = newestFirst ? eventsDiv : containerDiv.querySelector( 'h2' )
        const spanMin = spanStart?.getBoundingClientRect().top ?? 0
        const spanMax = noteDiv.querySelector( 'h2' )?.getBoundingClientRect().top ?? 0

        containerDiv.style.setProperty( '--timeline-span-length', `${Math.abs( axisMax - axisMin )}px` )
        noteDiv     .style.setProperty( '--timeline-span-length', `${Math.abs( spanMax - spanMin )}px` )
      }
    }

    const showInnerNotes = ( visible: boolean ) => {
      const allNotes = Array.from( timeline.children )
      const start = allNotes.indexOf( noteDivs[0] )
      const end = allNotes.indexOf( noteDivs[noteDivs.length - 1] )
      const innerNotes = newestFirst ? allNotes.slice( end, start ) : allNotes.slice( start + 1, end + 1 )
      innerNotes.forEach(( note: DivWithCalcFunc ) => {
        note.style.display = visible ? 'block' : 'none'
      })

      // time spans that were folded before stay folded
      if ( visible ) {
        innerNotes.forEach(( note: DivWithCalcFunc ) => {
          note.foldAgain?.()
        })
      }
    }

    ( containerDiv as DivWithCalcFunc ).foldAgain = () => {
      if ( noteDivs.length > 1 && containerDiv.getAttribute( 'collapsed' ) === 'true' ) {
        showInnerNotes( false )
      }
    }

    containerDiv.addEventListener( 'click', ( event ) => {
      event.preventDefault()

      const collapsed = !JSON.parse( containerDiv.getAttribute( 'collapsed' ) ?? '{}' )
      containerDiv.setAttribute( 'collapsed', String( collapsed ))

      Array.from( containerDiv.getElementsByTagName( 'p' )).forEach(( p ) => {
        p.style.display = collapsed ? 'none' : 'block'
      })

      /* 
       * If this event has a duration (and thus has an end note),
       * we hide all elements between the start and end
       * note along with the end note itself
       */
      if ( noteDivs.length > 1 ) {
        const h2 = containerDiv.querySelector( 'h2' )
        if ( !h2 ) {
          return
        }

        h2.innerText = collapsed && datedTo[1] ? datedTo[1] : datedTo[0]
        showInnerNotes( !collapsed )
      }

      // time spans around this one and those inside of it may have changed their length
      timeline.querySelectorAll( '.timeline-tail' ).forEach(( note: DivWithCalcFunc ) => {
        note.calcLength?.()
      })
    })

    /* 
     * doesn't apply to vertical timelines?
     * noteContainer[0].addEventListener( 'click', ( event ) => {
     *   event.preventDefault()
     *   const currentStyle = eventContainer.style
     *   if ( currentStyle.getPropertyValue( 'display' ) === 'none' ) {
     *     currentStyle.setProperty( 'display', 'block' )
     *     return
     *   }
     *
     *   // note from https://github.com/Darakah/obsidian-timelines/pull/58
     *   // TODO: Stop Propagation: don't close timeline-card when clicked.
     *   // `vis-timeline-graph2d.js` contains a method called `_updateContents` that makes the display
     *   // attribute disappear on click via line 7426: `element.innerHTML = '';`
     *   currentStyle.setProperty( 'display', 'none' )
     * })
     */

    for ( const eventAtDate of timelineNotes[date] ) {
      const noteCard = eventsDiv.createDiv({ cls: 'timeline-card' })
      createInternalLinkOnNoteCard( eventAtDate, noteCard )

      if ( eventAtDate.classes ) {
        noteCard.addClass( ...String( eventAtDate.classes ).split( /\s+/ ).filter( Boolean ))
      }

      if ( eventAtDate.img ) {
        noteCard.createDiv({
          cls: 'thumb',
          attr: { style: imageStyle( eventAtDate.img ) }
        })
      }

      // todo : add more support for other custom classes
      if ( eventAtDate.color ) {
        handleColor( eventAtDate.color, noteCard )
      }

      if ( eventAtDate.body ) {
        noteCard.createEl( 'p', { text: eventAtDate.body.trim() })
      }
    }

    sortAndRenderNestedEvents( noteDivs, timeline )

    eventCount++
  }

  // The time spans are nested from old to new, so the timeline is only turned around when it is complete
  if ( newestFirst ) {
    timeline.classList.add( 'timeline-newest-first' )
    Array.from( timeline.children ).reverse().forEach(( note ) => {
      timeline.appendChild( note )
    })
  }

  // Replace the selected tags with the timeline html
  el.appendChild( timeline )

  // Initial length calculation must be done after appending notes to document
  el.querySelectorAll( '.timeline-tail' ).forEach(( note: DivWithCalcFunc ) => {
    note.calcLength?.()
  })

  return
}
