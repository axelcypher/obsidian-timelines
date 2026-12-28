import { FrontMatterCache, MetadataCache, Notice, TFile, Vault, normalizePath } from 'obsidian'
import { DataItem, IdType } from 'vis-timeline'

import {
  EventCountData,
  EventDataObject,
  EventItem,
  EventTypeNumbers,
  FrontMatterKeys,
  GetFileDataInput,
  YearDisplayOptions,
} from '../types'
import { DEFAULT_FRONTMATTER_KEYS } from '../constants'
import { findMatchingFrontMatterKey, isGiven } from './frontmatter'
import { logger } from './debug'

// todo: figure out more deterministic way of checking whether an object is of type FrontMatterCache
export const isFrontMatterCacheType = ( value: unknown ): value is FrontMatterCache => {
  return !( value instanceof HTMLElement )
}

export const isHTMLElementType = ( value: unknown ): value is HTMLElement => {
  return value instanceof HTMLElement
}

export const buildCombinedTimelineDataObject = ( event: EventItem, obj: object = {}) => {
  return {
    ...buildBaseDataItem(),
    ...event,
    ...obj
  }
}

const buildBaseDataItem = (): Omit<DataItem, 'id'> & { id: IdType } => {
  // export interface DataItem {
  //   className?: string;
  //   content: string;
  //   end?: Date | number | string;
  //   group?: any;
  //   id?: string | number;
  //   start: Date | number | string;
  //   style?: string;
  //   subgroup?: string | number;
  //   title?: string;
  //   type?: string;
  //   editable?: boolean | {
  //     remove?: boolean;
  //     updateGroup?: boolean;
  //     updateTime?: boolean;
  //   }
  //   selectable?: boolean;
  //   limitSize?: boolean;
  // }

  const baseDataItem: Omit<DataItem, 'id'> & { id: IdType } = {
    // skipped optional keys that will be provided by the event 
    // className: eventItem.className,
    // end: eventItem.end ?? '',

    content: '', // will be overwritten by the event content
    group:    1, // can be overwritten by the event group
    id:      '', // will be overwritten by the event id
    start:   '', // will be overwritten by the event start

    editable:   false,
    limitSize:  false,
    selectable: true,
    style:      undefined,
    title:      undefined,
  }

  return baseDataItem
}

/**
 * Gets the number of events (HTML or Frontmatter) in a file.
 *
 * @param {GetFileDataInput} getFileData - an object containing the file to get the events from,
 *   the Obsidian vault object, and the Obsidian fileCache
 * @param {EventCountData} eventData - (optional) if provided, will use this instead of getting the events from the file
 * @param {FrontMatterKeys} frontMatterKeys - the names the start date may have in the properties
 *
 * @returns
 */
export async function getNumEventsInFile(
  getFileData: GetFileDataInput | null,
  eventData: EventCountData | null = null,
  frontMatterKeys: FrontMatterKeys = DEFAULT_FRONTMATTER_KEYS
): Promise<EventTypeNumbers> {
  let combinedEventsAndFrontMatter = eventData
  if ( !combinedEventsAndFrontMatter ) {
    logger( 'getNumEventsInFile | no eventData, getting events from file' )
    const { file, appVault, fileCache } = getFileData ?? {}
    combinedEventsAndFrontMatter = await getEventsInFile( file, appVault, fileCache )
  }

  const events = combinedEventsAndFrontMatter?.filter( isHTMLElementType )
  // even though there should only ever be 1, we still filter so that we get back an array
  const frontMatter = combinedEventsAndFrontMatter?.filter( isFrontMatterCacheType ).filter(( properties ) => {
    return isFrontMatterEvent( properties, events?.length ?? 0, frontMatterKeys )
  })

  logger( 'getNumEventsInFile | events & frontmatter', { events, frontMatter })
  const numFrontMatter = frontMatter?.length ?? 0
  const numEvents = events?.length ?? 0

  return { numEvents, numFrontMatter, totalEvents: numEvents + numFrontMatter }
}

export const hasStartDate = ( frontMatter: FrontMatterCache, frontMatterKeys: FrontMatterKeys ): boolean => {
  return ['startDate', ...( frontMatterKeys?.startDateKey ?? [] )].some(( key ) => {
    return isGiven( frontMatter[key] )
  })
}

/** Whether the properties of a note are an event, next to this many events in its text. */
export const isFrontMatterEvent = (
  frontMatter: FrontMatterCache, numEvents: number, frontMatterKeys: FrontMatterKeys
): boolean => {
  const { showOnTimeline } = frontMatter
  if ( String( showOnTimeline ) === 'false' || !hasStartDate( frontMatter, frontMatterKeys )) {
    return false
  }

  return !numEvents || Boolean( showOnTimeline )
}

/**
 * The text of a note without the code that shows how an event is written.
 * All other code stays, it may be part of an event.
 */
const withoutExamples = ( text: string ): string => {
  const omitExample = ( code: string ) => {
    return code.includes( 'ob-timelines' ) ? '' : code
  }

  // blocks between ``` or ~~~, also in quotes and lists
  const block = /^[ \t>]*(?:(?:[-*+]|\d+[.)])[ \t]+)?(`{3,}(?=[^`\n]*$)|~{3,}).*\n[\s\S]*?^[ \t>]*\1[`~]*[ \t]*$/gm
  const inline = /(`+)[^`\n]+\1/g

  return text.replace( block, omitExample ).replace( inline, omitExample )
}

export const getEventsInFile = async (
  file: TFile | null | undefined,
  appVault: Vault | null | undefined,
  fileCache: MetadataCache | null | undefined,
  editorText?: string
): Promise<EventCountData | null> => {
  if ( !file || !appVault || !fileCache ) {
    return null
  }

  const fileEvents: EventCountData = []
  const text = editorText || await appVault.cachedRead( file )
  const doc = ( new DOMParser()).parseFromString( withoutExamples( text ), 'text/html' )
  const rawEvents = doc.getElementsByClassName( 'ob-timelines' )
  fileEvents.push( ...Array.from( rawEvents ).filter( isHTMLElementType ))

  const frontMatterData = fileCache.getFileCache( file )?.frontmatter
  if ( frontMatterData ) {
    fileEvents.push( frontMatterData )
  }

  logger( 'getEventsInFile | fileEvents', fileEvents )

  return fileEvents
}

export const getEventData = (
  eventObject: HTMLElement | FrontMatterCache,
  file: TFile,
  frontMatterKeys: FrontMatterKeys,
): EventDataObject | null => {
  logger( 'getEventData | function starting for eventObject:', eventObject )
  const startDate = retrieveEventValue(
    eventObject, 'startDate', '', frontMatterKeys?.startDateKey
  )
  if ( !startDate ) {
    new Notice( `No date found for ${file.name}` )
    return null
  }

  // defaults
  const defaultBody    = isHTMLElementType( eventObject ) ? eventObject.innerText : ''

  // event parameters
  const classes        = retrieveEventValue( eventObject, 'classes', '' )
  const color          = retrieveEventValue( eventObject, 'color', '' )
  const endDate        = retrieveEventValue(
    eventObject, 'endDate', startDate, frontMatterKeys?.endDateKey
  )
  const era            = retrieveEventValue( eventObject, 'era', '' )
  const eventImg       = retrieveEventValue( eventObject, 'img', '' )
  const group          = retrieveEventValue( eventObject, 'group', '' )
  const noteBody       = retrieveEventValue( eventObject, 'description', defaultBody )
  const notePath       = retrieveEventValue( eventObject, 'path', '/' + normalizePath( file.path ))
  const noteTitle      = retrieveEventValue(
    eventObject, 'title', file.basename, frontMatterKeys?.titleKey
  )
  const pointsTo       = retrieveEventValue( eventObject, 'pointsTo', '' )
  const tags           = retrieveEventValue( eventObject, 'tags', '' ) ?? ''
  const type           = retrieveEventValue( eventObject, 'type', 'box' )
  const showOnTimeline = retrieveEventValue( eventObject, 'showOnTimeline', 'false' )
  const yearDisplayOptions = getEventYearDisplayOptions( eventObject )

  const eventData: EventDataObject = {
    classes,
    color,
    endDate,
    era,
    eventImg,
    group,
    noteBody,
    notePath,
    noteTitle,
    pointsTo,
    showOnTimeline: String( showOnTimeline ) !== 'false',
    startDate,
    tags,
    type,
    yearAbsolute: yearDisplayOptions.absolute,
    yearLocale: yearDisplayOptions.locale,
    yearPrecision: yearDisplayOptions.precision,
    yearScale: yearDisplayOptions.scale,
    yearUnit: yearDisplayOptions.unit,
  }

  logger( 'getEventData | full event:', { eventData })
  return eventData
}

export const getEventYearDisplayOptions = (
  eventObject: HTMLElement | FrontMatterCache
): YearDisplayOptions => {
  const rawYearAbsolute = retrieveOptionalEventValue( eventObject, 'yearAbsolute', ['yearAbsolute', 'year-absolute'] )
  const rawYearLocale = retrieveOptionalEventValue( eventObject, 'yearLocale', ['yearLocale', 'year-locale'] )
  const rawYearPrecision = retrieveOptionalEventValue( eventObject, 'yearPrecision', ['yearPrecision', 'year-precision'] )
  const rawYearScale = retrieveOptionalEventValue( eventObject, 'yearScale', ['yearScale', 'year-scale'] )
  const rawYearUnit = retrieveOptionalEventValue( eventObject, 'yearUnit', ['yearUnit', 'year-unit'] )
  const hasYearDisplayOptions = [
    rawYearAbsolute,
    rawYearLocale,
    rawYearPrecision,
    rawYearScale,
    rawYearUnit,
  ].some(( value ) => {
    return value !== undefined && value !== ''
  })

  return {
    absolute: parseOptionalBoolean( rawYearAbsolute ),
    locale: rawYearLocale || undefined,
    precision: parseOptionalNumber( rawYearPrecision ),
    scale: parseOptionalNumber( rawYearScale ),
    unit: hasYearDisplayOptions ? rawYearUnit : undefined,
  }
}

const retrieveOptionalEventValue = (
  eventData: HTMLElement | FrontMatterCache,
  datasetKey: string,
  frontMatterKeys: string[],
): string | undefined => {
  if ( isHTMLElementType( eventData )) {
    const value = eventData.dataset[datasetKey]
    return value
  }

  for ( const key of frontMatterKeys ) {
    if ( Object.prototype.hasOwnProperty.call( eventData, key )) {
      const value = eventData[key]
      return value === undefined || value === null ? undefined : value.toString()
    }
  }

  return undefined
}

const parseOptionalNumber = ( value: string | undefined ): number | undefined => {
  if ( value === undefined || value === '' ) {
    return undefined
  }

  const parsedValue = Number( value )
  return Number.isFinite( parsedValue ) ? parsedValue : undefined
}

const parseOptionalBoolean = ( value: string | undefined ): boolean | undefined => {
  if ( value === undefined || value === '' ) {
    return undefined
  }

  return value.toString().toLowerCase() === 'true'
}

const retrieveEventValue = (
  eventData: HTMLElement | FrontMatterCache,
  datasetKey: string,
  defaultValue: string,
  frontMatterKeys?: string[] | null,
): string => {
  if ( isHTMLElementType( eventData )) {
    return retrieveHTMLValue( eventData, datasetKey, defaultValue )
  } else {
    return retrieveFrontMatterValue( eventData, datasetKey, defaultValue, frontMatterKeys )
  }
}

const retrieveHTMLValue = (
  event: HTMLElement,
  datasetKey: string,
  defaultValue: string = '',
): string => {
  logger( 'retrieveHTMLValue | datasetKey:', { key: datasetKey, value: event.dataset[datasetKey], defaultValue })
  const result = event.dataset[datasetKey]

  if ( !result || result === '' ) {
    return defaultValue
  }

  return result
}

const retrieveFrontMatterValue = (
  event: FrontMatterCache,
  datasetKey: string,
  defaultValue: string = '',
  frontMatterKeys?: string[] | null,
): string => {
  logger( 'retrieveFrontMatterValue | datasetKey:', datasetKey )
  const alternativeValue = frontMatterKeys && findMatchingFrontMatterKey( event, frontMatterKeys )
  const result = event[datasetKey]
    ?? alternativeValue

  // the year 0 or a title of 0, for all other keys it is nothing to show
  if ( result === 0 && ['startDate', 'endDate', 'title'].includes( datasetKey )) {
    return '0'
  }

  if ( !result || result === '' ) {
    return defaultValue
  }

  return result
}
