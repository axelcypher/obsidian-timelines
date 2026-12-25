// A page without a browser: just enough DOM for the plugin, with the methods Obsidian adds to it.
// Nothing is drawn, and what the stand-in does not know throws instead of quietly returning nothing.
// Import it before the plugin, which uses `document` and the other globals set at the end.

const VOID_TAGS = ['br', 'hr', 'img', 'input']
const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': '\u00a0' }
const HTML_TOKENS = /<!--[^]*?-->|<\/([a-z][^\s/>]*)[^>]*>|<([a-z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>|[^<]+|</gi
const HTML_ATTRIBUTES = /([^\s=/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g

const escapeText = ( text ) => {
  return text.replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' )
}
const escapeAttribute = ( text ) => {
  return escapeText( text ).replace( /"/g, '&quot;' )
}
const unescapeHtml = ( html ) => {
  return html.replace( /&(?:amp|lt|gt|quot|#39|nbsp);/g, ( entity ) => {
    return ENTITIES[entity]
  })
}

/** Where an element sits on the page, asked by the plugin for the length of time spans. Set by the tests. */
export const layout = {
  top: () => {
    return 0
  }
}

/** What waits for the next drawn frame; the tests draw it with `drawFrame`. */
const frames = new Map()
export const drawFrame = () => {
  const waiting = [...frames.values()]
  frames.clear()
  waiting.forEach(( run ) => {
    run()
  })
  return waiting.length
}

const observers = new Set()
const report = ( record ) => {
  observers.forEach(( observer ) => {
    observer.take( record )
  })
}

class Node {
  childNodes = []
  parentNode = null

  get children() {
    return this.childNodes.filter(( node ) => {
      return node instanceof HTMLElement
    })
  }
  get firstChild() {
    return this.childNodes[0] ?? null
  }
  get nextElementSibling() {
    const siblings = this.parentNode?.children ?? []
    return siblings[siblings.indexOf( this ) + 1] ?? null
  }
  get isConnected() {
    return document.documentElement.contains( this )
  }
  contains( node ) {
    while ( node && node !== this ) node = node.parentNode
    return node === this
  }
  remove() {
    if ( !this.parentNode ) return
    this.parentNode.childNodes.splice( this.parentNode.childNodes.indexOf( this ), 1 )
    this.parentNode = null
  }
  appendChild( node ) {
    node.remove()
    this.childNodes.push( node )
    node.parentNode = this
    report({ type: 'childList', target: this, addedNodes: [node] })
    return node
  }
  before( ...nodes ) {
    const parent = this.parentNode
    nodes.forEach(( node ) => {
      if ( node === this ) throw new Error( 'the stand-in cannot put an element in front of itself' )
      node.remove()
      parent.childNodes.splice( parent.childNodes.indexOf( this ), 0, node )
      node.parentNode = parent
      report({ type: 'childList', target: parent, addedNodes: [node] })
    })
  }
}

class Text extends Node {
  constructor( data ) {
    super()
    this.textContent = String( data )
  }
  html() {
    return escapeText( this.textContent )
  }
}

class Style {
  #element
  constructor( element ) {
    this.#element = element
    Object.freeze( this ) // any other property is unknown to the stand-in
  }
  #read() {
    const declarations = ( this.#element.getAttribute( 'style' ) ?? '' ).split( ';' ).filter(( part ) => {
      return part.trim()
    })
    return new Map( declarations.map(( part ) => {
      const colon = part.indexOf( ':' )
      return [part.slice( 0, colon ).trim(), part.slice( colon + 1 ).trim()]
    }))
  }
  getPropertyValue( name ) {
    return this.#read().get( name ) ?? ''
  }
  setProperty( name, value ) {
    const all = this.#read().set( name, String( value ))
    this.#element.setAttribute( 'style', [...all].map(( [key, val] ) => {
      return `${key}: ${val};`
    }).join( ' ' ))
  }
  get display() {
    return this.getPropertyValue( 'display' )
  }
  set display( value ) {
    this.setProperty( 'display', value )
  }
}

export class HTMLElement extends Node {
  attributes = new Map()
  listeners = []
  style = new Style( this )

  constructor( tag ) {
    super()
    this.tagName = tag.toUpperCase()
    this.dataset = new Proxy( this, {
      get: ( element, key ) => {
        return element.getAttribute( `data-${kebab( key )}` ) ?? undefined
      },
      set: ( element, key, value ) => {
        element.setAttribute( `data-${kebab( key )}`, value )
        return true
      },
    })
    this.classList = {
      add: ( name ) => {
        if ( name === '' ) throw new Error( "Failed to execute 'add' on 'DOMTokenList': The token must not be empty." )
        if ( /\s/.test( name )) {
          throw new Error( `Failed to execute 'add' on 'DOMTokenList': The token ('${name}') contains whitespace.` )
        }
        if ( !this.classList.contains( name )) this.className = `${this.className} ${name}`.trim()
      },
      contains: ( name ) => {
        return this.className.split( /\s+/ ).includes( name )
      },
    }
    if ( tag.toLowerCase() === 'a' ) {
      Object.defineProperty( this, 'href', {
        get: () => {
          return this.getAttribute( 'href' ) ?? ''
        },
        set: ( address ) => {
          this.setAttribute( 'href', address )
        }
      })
    }
  }

  getAttribute( name ) {
    return this.attributes.get( name ) ?? null
  }
  setAttribute( name, value ) {
    this.attributes.set( name, String( value ))
    report({ type: 'attributes', target: this, attributeName: name, addedNodes: [] })
  }
  get className() {
    return this.getAttribute( 'class' ) ?? ''
  }
  set className( names ) {
    this.setAttribute( 'class', names )
  }

  get textContent() {
    return this.childNodes.map(( node ) => {
      return node.textContent
    }).join( '' )
  }
  set textContent( text ) {
    this.empty()
    if ( String( text ) !== '' ) this.appendChild( new Text( text ))
  }
  // The same as `textContent` for everything that is not drawn, such as a parsed note.
  get innerText() {
    return this.textContent
  }
  set innerText( text ) {
    this.textContent = text
  }
  html( xml = false, xmlns = '' ) {
    const tag = this.tagName.toLowerCase()
    const attributes = [...this.attributes].map(( [name, value] ) => {
      return ` ${name}="${escapeAttribute( value )}"`
    }).join( '' )
    if ( VOID_TAGS.includes( tag )) return `<${tag}${xmlns}${attributes}${xml ? ' /' : ''}>`

    const content = this.childNodes.map(( node ) => {
      return node.html( xml )
    }).join( '' )
    return `<${tag}${xmlns}${attributes}>${content}</${tag}>`
  }
  get outerHTML() {
    return this.html()
  }

  /** Tag or class, nothing else. */
  matches( selector ) {
    if ( /^\.[\w-]+$/.test( selector )) return this.classList.contains( selector.slice( 1 ))
    if ( /^[a-z]\w*$/.test( selector )) return this.tagName === selector.toUpperCase()
    throw new Error( `the stand-in does not know the selector ${selector}` )
  }
  querySelectorAll( selector ) {
    return this.children.flatMap(( child ) => {
      return [...( child.matches( selector ) ? [child] : [] ), ...child.querySelectorAll( selector )]
    })
  }
  querySelector( selector ) {
    return this.querySelectorAll( selector )[0] ?? null
  }
  getElementsByClassName( name ) {
    return this.querySelectorAll( `.${name}` )
  }
  getElementsByTagName( name ) {
    return this.querySelectorAll( name )
  }

  addEventListener( type, run ) {
    this.listeners.push({ type, run })
  }
  /** What the user does here, handed up the page. */
  click( event = { target: this, defaultPrevented: false }) {
    event.preventDefault = () => {
      event.defaultPrevented = true
    }
    this.listeners.forEach(({ type, run }) => {
      if ( type === 'click' ) run( event )
    })
    this.parentNode?.click( event )
    return event
  }
  getBoundingClientRect() {
    return { top: layout.top( this ) }
  }

  // Obsidian's own additions to every element.
  createEl( tag, options = {}, build ) {
    const element = createEl( tag, options )
    build?.( element )
    return this.appendChild( element )
  }
  createDiv( options, build ) {
    return this.createEl( 'div', options, build )
  }
  setText( text ) {
    this.textContent = text
  }
  addClass( ...names ) {
    names.forEach( this.classList.add )
  }
  empty() {
    [...this.childNodes].forEach(( node ) => {
      node.remove()
    })
  }
}

const kebab = ( name ) => {
  return name.replace( /[A-Z]/g, ( letter ) => {
    return `-${letter.toLowerCase()}`
  })
}

const createElement = ( tag ) => {
  if ( !/^[a-z][\w-]*$/i.test( tag )) throw new Error( `'${tag}' is not a valid tag name` )
  return new HTMLElement( tag )
}

const createEl = ( tag, options ) => {
  const { cls, text, attr = {}, ...unknown } = typeof options === 'string' ? { cls: options } : options
  if ( Object.keys( unknown ).length ) throw new Error( `the stand-in does not know ${Object.keys( unknown )}` )

  const element = createElement( tag )
  if ( cls ) element.className = [cls].flat().join( ' ' )
  if ( text !== undefined && text !== null ) element.setText( text )
  Object.entries( attr ).forEach(( [name, value] ) => {
    element.setAttribute( name, value )
  })
  return element
}

class DOMParser {
  parseFromString( html, type ) {
    if ( type !== 'text/html' ) throw new Error( `the stand-in only reads HTML, not ${type}` )

    const body = createElement( 'body' )
    let parent = body
    for ( const [token, closing, opening, attributes] of html.matchAll( HTML_TOKENS )) {
      if ( token.startsWith( '<!--' )) continue
      if ( closing ) {
        let open = parent
        while ( open && open.tagName !== closing.toUpperCase()) open = open.parentNode
        if ( open && open !== body ) parent = open.parentNode
      } else if ( opening ) {
        const element = new HTMLElement( opening )
        for ( const [, name, double, single, bare] of attributes.matchAll( HTML_ATTRIBUTES )) {
          element.setAttribute( name.toLowerCase(), unescapeHtml( double ?? single ?? bare ?? '' ))
        }
        parent.appendChild( element )
        if ( !VOID_TAGS.includes( opening.toLowerCase())) parent = element
      } else {
        parent.appendChild( new Text( unescapeHtml( token )))
      }
    }
    return {
      body,
      getElementsByClassName: ( name ) => {
        return body.getElementsByClassName( name )
      }
    }
  }
}

class XMLSerializer {
  serializeToString( element ) {
    return element.html( true, ' xmlns="http://www.w3.org/1999/xhtml"' )
  }
}

class MutationObserver {
  constructor( callback ) {
    this.callback = callback
    this.records = []
  }
  observe( target, options ) {
    this.target = target
    this.options = options
    observers.add( this )
  }
  disconnect() {
    observers.delete( this )
    this.records = []
  }
  take( record ) {
    const { attributes, attributeFilter, childList, subtree } = this.options
    const wanted = record.type === 'attributes'
      ? attributes && ( !attributeFilter || attributeFilter.includes( record.attributeName ))
      : childList
    const inside = subtree ? this.target.contains( record.target ) : this.target === record.target
    if ( !wanted || !inside ) return

    this.records.push( record )
    if ( this.records.length > 1 ) return
    queueMicrotask(() => {
      const records = this.records
      this.records = []
      if ( records.length ) this.callback( records )
    })
  }
}

class StyleSheet {
  cssRules = []
  insertRule( rule, index ) {
    this.cssRules.splice( index, 0, rule )
    return index
  }
}

const documentElement = new HTMLElement( 'html' )
globalThis.document = {
  createElement,
  documentElement,
  // As in Obsidian: the editor's sheet, the app's own, the one of the plugin.
  styleSheets: [new StyleSheet(), new StyleSheet(), new StyleSheet()],
}
document.body = documentElement.createEl( 'body' )

globalThis.window = {
  requestAnimationFrame: ( run ) => {
    const id = Math.max( 0, ...frames.keys()) + 1
    frames.set( id, run )
    return id
  },
  cancelAnimationFrame: ( id ) => {
    frames.delete( id )
  },
}

Object.assign( globalThis, { createEl, DOMParser, HTMLElement, MutationObserver, XMLSerializer })
