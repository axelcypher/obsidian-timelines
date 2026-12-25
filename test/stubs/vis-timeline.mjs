// Stand-in for the horizontal timeline: keeps what it is given and draws nothing.

/** All horizontal timelines drawn so far. */
export const drawn = []

export class Timeline {
  listeners = {}

  constructor( container, items, groups, options ) {
    Object.assign( this, { container, items, groups, options })
    drawn.push( this )
  }
  on( event, run ) {
    this.listeners[event] = run
  }
}
