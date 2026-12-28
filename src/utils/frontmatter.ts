import { FrontMatterCache, parseYaml } from 'obsidian'
import { logger } from './debug'

/** Whether a property has a value. 0 is one as well, the year 0. */
export const isGiven = ( value: unknown ): boolean => {
  return Boolean( value ) || value === 0
}

export const findMatchingFrontMatterKey = ( frontMatter: FrontMatterCache | null, keys: string[] ): string | null => {
  logger( 'findMatchingFrontMatterKey | keys:', keys )
  if ( keys?.length === 1 ) {
    return frontMatter?.[keys[0]]
  }

  if ( !keys ) {
    return null
  }

  for ( const key of keys ) {
    if ( frontMatter && isGiven( frontMatter[key] )) {
      return frontMatter[key]
    }
  }

  logger( `findMatchingFrontMatterKey | No matching key found for ${keys}` )
  return null
}

/** The properties as an object, or null if there is something else in the block. */
const readProperties = ( yaml: string ): Record<string, unknown> | null => {
  try {
    const properties = parseYaml( yaml ) ?? {}
    return typeof properties === 'object' && !Array.isArray( properties ) ? properties : null
  } catch {
    return null
  }
}

/**
 * Work out what to insert so that the properties of a note get the keys they do not have yet.
 * Everything that is already there stays as it is written.
 *
 * @param note - the text of the note
 * @param values - the keys to add, with their values
 * @param otherNames - other names a key may have in the note. If one is there, the key is not added, it would hide it
 *
 * @returns the text and its place, null if the note has no properties, 'unreadable' if nothing can be added safely
 */
export const mergeFrontMatter = (
  note: string,
  values: Record<string, unknown>,
  otherNames: Record<string, string[]>
): { text: string, offset: number } | 'unreadable' | null => {
  const block = /^(---[ \t]*\n)([\s\S]*?)^---[ \t]*$/m.exec( note )
  if ( !block || block.index !== 0 ) {
    return null
  }

  const [, opening, yaml] = block
  const existing = readProperties( yaml )
  if ( !existing ) {
    return 'unreadable'
  }

  const existingKeys = Object.keys( existing ).map(( key ) => {
    return key.toLowerCase()
  })
  const missing = Object.entries( values ).filter(( [key] ) => {
    return ![key, ...( otherNames[key] ?? [] )].some(( name ) => {
      return existingKeys.includes( name.toLowerCase())
    })
  }).map(( [key, value] ) => {
    return [JSON.stringify( key ), JSON.stringify( value )]
  })
  if ( !missing.length ) {
    return { text: '', offset: 0 }
  }

  let place = yaml.length
  let text = missing.map(( [key, value] ) => {
    return `${key.slice( 1, -1 )}: ${value}\n`
  }).join( '' )

  // properties in braces, as this plugin writes them into a note without any
  if ( yaml.trimStart().startsWith( '{' )) {
    place = yaml.lastIndexOf( '}' )
    text = ( existingKeys.length ? ',' : '' ) + missing.map(( pair ) => {
      return pair.join( ':' )
    }).join( ',' )
  }

  // make sure that all of it can still be read
  const merged = readProperties( yaml.slice( 0, place ) + text + yaml.slice( place ))
  if ( !merged || Object.keys( merged ).length !== existingKeys.length + missing.length ) {
    return 'unreadable'
  }

  return { text, offset: opening.length + place }
}
