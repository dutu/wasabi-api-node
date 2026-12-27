# wasabi-api-node

[![Tests](https://github.com/dutu/wasabi-api-node/actions/workflows/nodejs-ci.yml/badge.svg)](https://github.com/dutu/wasabi-api-node/actions/workflows/nodejs-ci.yml)

**wasabi-api-node** is a lightweight Node.js client for the Wasabi Wallet JSON-RPC API. It supports HTTP Basic Authentication, optional SOCKS5 routing, HTTPS reverse proxies and custom TLS dispatchers.

The client stays close to Wasabi's protocol: request parameters are forwarded unchanged, complete JSON-RPC responses are returned and wallet-specific business logic is not implemented.

## Contents

* [Requirements](#requirements)
* [Installation](#installation)
* [Quick start](#quick-start)
* [Constructor configuration](#constructor-configuration)
* [Public API](#public-api)
* [Errors](#errors)
* [Debugging](#debugging)
* [Release notes](#release-notes)
* [Documentation](#documentation)
* [License](#license)

## Requirements

Node.js 22.13.0 or later is required. The package uses native ES modules and has no build step.

Wasabi's JSON-RPC server must be enabled separately. The default local RPC endpoint is `http://127.0.0.1:37128/`. See the [official Wasabi RPC documentation](https://docs.wasabiwallet.io/using-wasabi/RPC.html) for server setup, parameters and response schemas.

## Installation

```sh
npm install wasabi-api-node
```

Use a `.mjs` file or set `"type": "module"` in your application's `package.json`.

## Quick start

The package exports `WasabiClient` as both the default and a named export. Set the environment variables below to your Wasabi RPC URL and credentials.

```js
import WasabiClient from 'wasabi-api-node'

const client = new WasabiClient({
  rpcUrl: process.env.WASABI_RPC_URL,
  rpcUsername: process.env.WASABI_RPC_USERNAME,
  rpcPassword: process.env.WASABI_RPC_PASSWORD
})

await client.loadWallet(['My Wallet'])

const wallet = client.wallet('My Wallet')
const walletInfo = await wallet.getWalletInfo()
const history = await wallet.getHistory()
const unspentCoins = await wallet.listUnspentCoins()

console.log(walletInfo.result)
console.log(history.result)
console.log(unspentCoins.result)
```

`client.wallet(name)` creates a local wallet handle without making an RPC request, loading the wallet or checking that it exists. Calls through different wallet handles share the same client connection settings and request queue.

## Constructor configuration

`new WasabiClient(options)` accepts one options object:

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `rpcUrl` | string | Required | Root HTTP or HTTPS URL, including the port and any reverse-proxy prefix. URL credentials, query strings and fragments are rejected. |
| `rpcUsername` | string | Required | Non-empty HTTP Basic Authentication username. A colon is not allowed. |
| `rpcPassword` | string | Required | Non-empty HTTP Basic Authentication password. |
| `proxyUrl` | string | None | Optional `socks5://` or `socks5h://` proxy URL with an explicit port. Cannot be combined with `dispatcher`. |
| `proxyPooling` | boolean | `false` | Reuse owned proxy connections across requests. Requires `proxyUrl`; release them with `await client.close()`. |
| `dispatcher` | Undici dispatcher | None | Optional caller-owned transport for custom TLS or mutual TLS. The client does not close it. Cannot be combined with `proxyUrl`. |
| `timeoutMs` | integer | `30000` | Request timeout in milliseconds (1 to 2147483647), excluding time spent waiting in the client's request queue. |
| `rejectRpcErrors` | boolean | `true` | Throw `WasabiRpcError` for JSON-RPC error responses. Set to `false` to return the complete error response. |

```js
const client = new WasabiClient({
  rpcUrl: 'https://rpc.example.com/wasabi/',
  rpcUsername: 'rpc-user',
  rpcPassword: 'rpc-password',
  timeoutMs: 10000,
  rejectRpcErrors: false
})
```

See [ADVANCED_USAGE.md](https://github.com/dutu/wasabi-api-node/blob/master/ADVANCED_USAGE.md) for SOCKS5 and custom TLS examples.

## Public API

RPC methods resolve with the complete JSON-RPC response on success. Read the Wasabi result from `response.result`; the client does not unwrap or transform it. Successful responses from methods that return no value, such as `loadWallet()` and `setLabel()`, may omit `result`.

The module supports all 27 documented RPC methods plus the experimental `query` method in Wasabi Wallet v2.8.5. Generic `call()` methods remain available for future RPC additions.

### Client methods

| Method | Wasabi RPC method |
| --- | --- |
| `getStatus(options)` | `getstatus` |
| `listWallets(options)` | `listwallets` |
| `getFeeRates(options)` | `getfeerates` |
| `loadWallet(params, options)` | `loadwallet` |
| `createWallet(params, options)` | `createwallet` |
| `recoverWallet(params, options)` | `recoverwallet` |
| `broadcast(params, options)` | `broadcast` |
| `query(params, options)` | `query` |
| `stop(options)` | `stop` |
| `call(method, params, options)` | Any root-level RPC method |
| `wallet(walletName)` | Creates a local wallet handle |
| `close()` | Drains accepted requests and permanently closes the client |

`query()` calls Wasabi's experimental Scheme scripting endpoint and requires Wasabi's scripting feature to be enabled on the server.

`close()` waits for accepted requests, releases any owned proxy pool and rejects subsequent RPC calls from the client or its wallet handles, even when proxy pooling is disabled. Caller-owned dispatchers remain open. Repeated calls return the same Promise.

### Wallet methods

Create a handle with `const wallet = client.wallet('Wallet name')`. The read-only `wallet.walletName` property exposes the configured wallet name.

| Method | Wasabi RPC method |
| --- | --- |
| `getWalletInfo(options)` | `getwalletinfo` |
| `getHistory(options)` | `gethistory` |
| `listCoins(options)` | `listcoins` |
| `listUnspentCoins(options)` | `listunspentcoins` |
| `getNewAddress(params, options)` | `getnewaddress` |
| `listKeys(options)` | `listkeys` |
| `setLabel(params, options)` | `setlabel` |
| `send(params, options)` | `send` |
| `build(params, options)` | `build` |
| `buildUnsafeTransaction(params, options)` | `buildunsafetransaction` |
| `speedUpTransaction(params, options)` | `speeduptransaction` |
| `cancelTransaction(params, options)` | `canceltransaction` |
| `excludeFromCoinJoin(params, options)` | `excludefromcoinjoin` |
| `startCoinJoin(params, options)` | `startcoinjoin` |
| `payInCoinJoin(params, options)` | `payincoinjoin` |
| `listPaymentsInCoinJoin(options)` | `listpaymentsincoinjoin` |
| `cancelPaymentInCoinJoin(params, options)` | `cancelpaymentincoinjoin` |
| `startCoinJoinSweep(params, options)` | `startcoinjoinsweep` |
| `stopCoinJoin(options)` | `stopcoinjoin` |
| `call(method, params, options)` | Any wallet-level RPC method |

### Parameters and request IDs

Methods that take Wasabi parameters accept an object with the exact RPC parameter names or an array in RPC parameter order. Parameters are forwarded unchanged; Wasabi validates their contents. Unknown named parameters may be ignored by Wasabi. If `params` is `undefined`, it is omitted from the request.

Each RPC method accepts an optional final `options` object. Use `options.id` to set a non-empty string JSON-RPC request ID. If it is omitted, the client generates a UUID.

```js
const loading = await client.loadWallet(
  { walletName: 'My Wallet' },
  { id: 'load-wallet' }
)

const wallet = client.wallet('My Wallet')
const address = await wallet.getNewAddress(
  { label: 'Invoice', taproot: false },
  { id: 'new-address' }
)
```

Methods without Wasabi parameters accept `options` as their only argument:

```js
const status = await client.getStatus({ id: 'status-1' })
```

Use `call(method, params, options)` for a new or experimental Wasabi RPC method that does not yet have a dedicated wrapper.

```js
const response = await client.call(
  'futureMethod',
  { option: true },
  { id: 'future-call' }
)
```

Requests sent through one client are serialized, matching Wasabi's request handling. JSON-RPC batch requests, automatic retries and HTTP redirect following are not implemented.

## Errors

All custom error classes extend `WasabiError`. Input validation may throw the native `TypeError`.

| Error class | Cause | Details |
| --- | --- | --- |
| `TypeError` | Invalid constructor options, wallet name, method name, request options, request ID or unserializable parameters | The request is not sent. |
| `WasabiTransportError` | Connection, proxy, timeout, body-read or owned-dispatcher cleanup failure, or a call after `close()` | The underlying failure, when available, is in `error.cause`. |
| `WasabiHttpError` | Non-2xx HTTP response, including an unfollowed redirect | `method`, `status`, `statusText` and response `body`. |
| `WasabiResponseError` | Invalid JSON, malformed JSON-RPC envelope or a response ID mismatch | A JSON parsing failure is available as `error.cause`. |
| `WasabiRpcError` | JSON-RPC error response when `rejectRpcErrors` is `true` | `method`, `code`, `data` and the complete `response`. |

```js
import {
  WasabiClient,
  WasabiHttpError,
  WasabiRpcError
} from 'wasabi-api-node'

try {
  await client.loadWallet(['Missing Wallet'])
} catch (error) {
  if (error instanceof WasabiRpcError) {
    console.error(error.code, error.message, error.response)
  } else if (error instanceof WasabiHttpError) {
    console.error(error.status, error.statusText)
  } else {
    throw error
  }
}
```

With `rejectRpcErrors: false`, a valid server-supplied JSON-RPC error envelope is returned unchanged. Transport, HTTP and malformed-response failures still reject.

Constructor and wallet-handle validation is synchronous and may throw `TypeError` immediately.

## Debugging

Diagnostic logging uses the [`debug`](https://www.npmjs.com/package/debug) package and is disabled by default. Enable the `wasabi:*` namespaces before starting the application:

```sh
DEBUG=wasabi:* node app.js
```

| Namespace | Output |
| --- | --- |
| `wasabi:rpc` | RPC method start, HTTP completion status and predefined failure category |

Debug output does not include the RPC URL, Basic Authentication credentials, wallet names, request bodies or response bodies.

## Release notes

See [GitHub Releases](https://github.com/dutu/wasabi-api-node/releases) for notable changes, fixes and migration notes. A separate changelog is not maintained.

## Documentation

* [Advanced usage: SOCKS5 proxies and custom TLS](https://github.com/dutu/wasabi-api-node/blob/master/ADVANCED_USAGE.md)
* [TypeScript declarations](https://github.com/dutu/wasabi-api-node/blob/master/TYPESCRIPT.md)
* [Development and testing](https://github.com/dutu/wasabi-api-node/blob/master/DEVELOPMENT.md)
* [Official Wasabi RPC documentation](https://docs.wasabiwallet.io/using-wasabi/RPC.html)

## License

[MIT](./LICENSE)
