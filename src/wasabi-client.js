import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import Debug from 'debug'
import { requireWalletName, requireOptions, requireString } from './options.js'
import { WasabiWallet } from './wasabi-wallet.js'
import { createProxyDispatcherFactory } from './proxy.js'
import {
  WasabiTransportError,
  WasabiHttpError,
  WasabiResponseError,
  WasabiRpcError
} from './errors.js'

const dbgRpc = Debug('wasabi:rpc')

const createRpcUrl = function createRpcUrl(rpcUrl) {
  requireString(rpcUrl, 'rpcUrl')
  const url = new URL(rpcUrl)

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new TypeError('rpcUrl must use HTTP or HTTPS')
  }

  if (url.username || url.password || url.search || url.hash) {
    throw new TypeError('rpcUrl cannot contain credentials, a query or a fragment')
  }

  url.pathname = `${url.pathname.replace(/\/+$/u, '')}/`
  return url.href
}

/** A Wasabi Wallet client using native fetch. Connection settings are immutable. */
export class WasabiClient {
  #rpcUrl
  #authorization
  #timeoutMs
  #rejectRpcErrors
  #dispatcher
  #createDispatcher
  #proxyDispatcher
  #closePromise
  #queue = Promise.resolve()

  /**
   * @param {object} options
   * @param {string} options.rpcUsername Wasabi's JsonRpcUser
   * @param {string} options.rpcPassword Wasabi's JsonRpcPassword
   * @param {string} options.rpcUrl Root HTTP(S) RPC URL
   * @param {string} [options.proxyUrl] SOCKS5 proxy URL, with destination DNS resolved by the proxy
   * @param {boolean} [options.proxyPooling=false] Reuse proxy connections until close(); requires proxyUrl
   * @param {import('undici').Dispatcher} [options.dispatcher] Caller-owned dispatcher; cannot be combined with proxyUrl
   * @param {number} [options.timeoutMs=30000] Timeout per dispatched request
   * @param {boolean} [options.rejectRpcErrors=true] Reject JSON-RPC errors while preserving their response
   */
  constructor(options = {}) {
    requireOptions(options)

    if (Object.hasOwn(options, 'host') || Object.hasOwn(options, 'port')) {
      throw new TypeError('Use rpcUrl to configure the host and port')
    }

    if (Object.hasOwn(options, 'walletName')) {
      throw new TypeError('Pass the wallet name to wallet(walletName) or loadWallet([walletName])')
    }

    const { rpcUrl, rpcUsername, rpcPassword, proxyUrl, proxyPooling = false, dispatcher, timeoutMs = 30000, rejectRpcErrors = true } = options
    this.#rpcUrl = createRpcUrl(rpcUrl)
    requireString(rpcUsername, 'rpcUsername')
    requireString(rpcPassword, 'rpcPassword')

    if (rpcUsername.includes(':')) {
      throw new TypeError('rpcUsername cannot contain a colon in HTTP Basic Authentication')
    }

    if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647) {
      throw new TypeError('timeoutMs must be an integer between 1 and 2147483647')
    }

    if (typeof rejectRpcErrors !== 'boolean') {
      throw new TypeError('rejectRpcErrors must be a boolean')
    }

    if (typeof proxyPooling !== 'boolean') {
      throw new TypeError('proxyPooling must be a boolean')
    }

    if (proxyPooling && proxyUrl === undefined) {
      throw new TypeError('proxyPooling requires proxyUrl')
    }

    if (dispatcher !== undefined) {
      if (dispatcher === null || typeof dispatcher !== 'object' || Array.isArray(dispatcher)
        || typeof dispatcher.dispatch !== 'function') {
        throw new TypeError('dispatcher must be an Undici-compatible dispatcher with a dispatch method')
      }

      if (proxyUrl !== undefined) {
        throw new TypeError('dispatcher cannot be combined with proxyUrl; configure proxying in the dispatcher')
      }
    }

    this.#authorization = `Basic ${Buffer.from(`${rpcUsername}:${rpcPassword}`, 'utf8').toString('base64')}`
    this.#timeoutMs = timeoutMs
    this.#rejectRpcErrors = rejectRpcErrors
    this.#dispatcher = dispatcher
    this.#createDispatcher = createProxyDispatcherFactory(proxyUrl, timeoutMs)
    this.#proxyDispatcher = proxyPooling ? this.#createDispatcher() : undefined
  }

  /** Drain accepted requests and close the owned proxy pool. Caller-owned dispatchers remain open. */
  close() {
    this.#closePromise ??= this.#queue.then(async () => {
      try {
        await this.#proxyDispatcher?.close()
      } catch (cause) {
        throw new WasabiTransportError(`Wasabi proxy dispatcher close failed: ${cause?.message ?? String(cause)}`, { cause })
      }
    })
    return this.#closePromise
  }

  getStatus(options) {
    return this.#request('getstatus', options)
  }

  /**
   * Call any RPC method at the root endpoint and return the complete response.
   * @param {string} method Wasabi RPC method name, forwarded unchanged
   * @param {object|Array<*>} [params] Wasabi's params value; undefined omits it
   * @param {object} [options] Request options
   * @param {string} [options.id] Request ID; defaults to a generated UUID
   */
  call(method, params, options) {
    return this.#request(method, options, { params })
  }

  listWallets(options) {
    return this.#request('listwallets', options)
  }

  createWallet(params, options) {
    return this.#request('createwallet', options, { params })
  }

  recoverWallet(params, options) {
    return this.#request('recoverwallet', options, { params })
  }

  broadcast(params, options) {
    return this.#request('broadcast', options, { params })
  }

  /** Execute a Scheme script; Wasabi requires its experimental scripting feature. */
  query(params, options) {
    return this.#request('query', options, { params })
  }

  /** Ask Wasabi to stop and exit. */
  stop(options) {
    return this.#request('stop', options)
  }

  /**
   * Create a wallet handle without making an RPC request or checking its state.
   * @param {string} walletName Name of the single wallet represented by the handle
   */
  wallet(walletName) {
    requireWalletName(walletName)
    return new WasabiWallet(walletName, (method, options, params) => this.#request(method, options, { walletName, params }))
  }

  /**
   * Forward loading parameters and return the JSON-RPC response.
   * @param {object|Array<*>} params Wasabi's loadwallet params value
   * @param {object} [options] Request options
   * @param {string} [options.id] Request ID; defaults to a generated UUID
   */
  loadWallet(params, options) {
    return this.#request('loadwallet', options, { params })
  }

  getFeeRates(options) {
    return this.#request('getfeerates', options)
  }

  async #request(method, options = {}, { walletName, params } = {}) {
    if (this.#closePromise !== undefined) {
      throw new WasabiTransportError('Wasabi client is closed')
    }

    requireString(method, 'method')
    requireOptions(options)
    const id = options.id === undefined ? randomUUID() : requireString(options.id, 'id')

    const endpoint = walletName !== undefined
      ? `${this.#rpcUrl}${encodeURIComponent(walletName)}`
      : this.#rpcUrl

    const request = { jsonrpc: '2.0', id, method }

    if (params !== undefined) {
      request.params = params
    }

    const body = JSON.stringify(request)
    const pending = this.#queue.then(() => this.#send(endpoint, request, body))

    // Advance the queue after either outcome. The caller still receives the rejection.
    this.#queue = pending.then(() => undefined, () => undefined)
    return pending
  }

  async #send(endpoint, request, requestBody) {
    const ownedDispatcher = this.#proxyDispatcher === undefined ? this.#createDispatcher?.() : undefined
    const dispatcher = this.#dispatcher ?? this.#proxyDispatcher ?? ownedDispatcher
    let response
    let body
    let failure
    let failed = false

    dbgRpc('POST %s', request.method)

    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: this.#authorization
        },
        body: requestBody,
        redirect: 'manual',
        signal: AbortSignal.timeout(this.#timeoutMs),
        ...(dispatcher === undefined ? {} : { dispatcher })
      })
      body = await response.text()
    } catch (cause) {
      failure = cause
      failed = true
    } finally {
      try {
        await ownedDispatcher?.destroy()
      } catch (cause) {
        failure = failed
          ? new AggregateError([failure, cause], 'Request and proxy cleanup failed')
          : cause
        failed = true
      }
    }

    if (failed) {
      dbgRpc('POST %s failed (%s)', request.method, failure?.name === 'TimeoutError' ? 'timeout' : 'transport error')
      throw new WasabiTransportError(`Wasabi ${request.method} request failed: ${failure?.message ?? String(failure)}`, { cause: failure })
    }

    if (!response.ok) {
      dbgRpc('POST %s failed (%s)', request.method, `HTTP ${response.status}`)
      throw new WasabiHttpError(request.method, response, body)
    }

    let payload

    try {
      payload = JSON.parse(body)
    } catch (cause) {
      dbgRpc('POST %s failed (%s)', request.method, 'invalid JSON')
      throw new WasabiResponseError(`Wasabi ${request.method} returned invalid JSON`, { cause })
    }

    if (payload === null || typeof payload !== 'object' || Array.isArray(payload)
      || payload.jsonrpc !== '2.0' || payload.id !== request.id) {
      dbgRpc('POST %s failed (%s)', request.method, 'invalid response')
      throw new WasabiResponseError(`Wasabi ${request.method} returned an invalid JSON-RPC envelope or mismatched ID`)
    }

    const hasResult = Object.hasOwn(payload, 'result')
    const hasError = Object.hasOwn(payload, 'error')

    if (hasError) {
      const error = payload.error

      if (hasResult || error === null || typeof error !== 'object' || Array.isArray(error)
        || !Number.isInteger(error.code) || typeof error.message !== 'string') {
        dbgRpc('POST %s failed (%s)', request.method, 'invalid RPC error')
        throw new WasabiResponseError(`Wasabi ${request.method} returned an invalid JSON-RPC error`)
      }

      if (this.#rejectRpcErrors) {
        dbgRpc('POST %s failed (%s)', request.method, 'RPC error')
        throw new WasabiRpcError(request.method, payload)
      }
    }

    dbgRpc('POST %s completed (%d)', request.method, response.status)
    return payload
  }
}
