import chroma, { type Color, valid } from 'chroma-js'

export const availableColors = ['orange', 'blue', 'green', 'red', 'purple', 'yellow', 'pink', 'gray']
const types = [ 'vis-background', 'vis-box', 'vis-point', 'vis-range', 'vis-line', 'vis-dot' ]
// STOP - did you remember to change the matching variables in horizontal-timeline.scss?


/**
 * Give a card its color
 *
 * @returns true if the color is one of those with a class of its own
 */
export const handleColor = ( color: string, noteCard: HTMLDivElement ): boolean => {
  if ( availableColors.includes( color )) {
    noteCard.addClass( color )
    return true
  }

  if ( !valid( color )) {
    console.warn( `Invalid color: ${color}` )
    return false
  }

  // STOP - did you remember to change the matching rules in vertical-timeline.scss?
  noteCard.style.setProperty( 'background-color', lightenBackground( chroma( color )))
  noteCard.style.setProperty( 'border', `1px solid ${chroma( color ).hex()}` )
  return false
}

type AddColorInput = {
  color: Color,
  selector: string,
  addon?: string,
  alpha?: number
}

const lightenBackground = ( color: Color, alpha: number = .3 ): string => {
  return color.brighten( .2 ).alpha( alpha ).hex()
}

const addColor = (
  {
    color,
    selector: startingElement,
    addon = '',
    alpha = .3
  }: AddColorInput,
  customClassName: string,
): string => {
  const lightenedBackground = lightenBackground( color, alpha )
  const selector = `${startingElement}.${customClassName}${addon}`
  const block = `{ filter: none; background-color: ${lightenedBackground}; border-color: ${color}; }\n`
  return `${selector} ${block}`
}

// the classes that already have their rules, for each stylesheet
const writtenClasses = new WeakMap<CSSStyleSheet, Set<string>>()

/**
 * Write the rules for a color without a class of its own, once for all events of that color
 *
 * @returns the class for the events, or null if there is no such color
 */
export const addDynamicColor = ( color: string ): string | null => {
  if ( !valid( color )) {
    return null
  }
  const colorObject = chroma( color )
  const id = `nid-color-${colorObject.hex().slice( 1 )}`

  // grab the stylesheet with all the .vis-X class rules
  // [0] is one with a bunch of .cm rules
  // [1] is obsidian's big ass stylesheet (over 1700 rules)
  // [2] is the one we want
  const stylesheet = document.styleSheets[Math.min( 2, document.styleSheets.length - 1 )]
  if ( !stylesheet ) {
    return id
  }

  const written = writtenClasses.get( stylesheet ) ?? new Set<string>()
  if ( written.has( id )) {
    return id
  }
  writtenClasses.set( stylesheet, written.add( id ))

  // add all the various parts that need coloring
  const newRules: string[] = []
  for ( const type of types ) {
    newRules.push( addColor({ color: colorObject, selector: '.vis-item' }, id ))
    newRules.push( addColor({ color: colorObject, selector: `.vis-item.${type}` }, id ))
    newRules.push( addColor({ color: colorObject, selector: `.vis-item.${type}.vis-selected`, alpha: .45 }, id ))
    newRules.push( addColor({ color: colorObject, selector: '.vis-item', addon: ':hover', alpha: .45 }, id ))
  }
  // STOP - did you remember to change the matching rules in horizontal-timeline.scss?

  for ( const rule of newRules ) {
    stylesheet.insertRule( rule, stylesheet.cssRules.length )
  }

  return id
}
