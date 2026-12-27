# Development

Requires Node.js 22.13.0 or later and npm. No build step is required.

Install dependencies and run the offline tests from the repository root:

```sh
npm ci
npm test
npm run test:types
```

The unit tests use the native Node.js test runner and strict assertions. They run local HTTP, HTTPS and SOCKS5 fixtures and do not require a running Wasabi instance.

## Project structure

```text
src/                  Client, wallet handle, errors and transport helpers
test/unit/            Offline public API and transport tests
test/integration/     Opt-in tests against a running Wasabi RPC server
test/helpers/         Local test utilities
test/fixtures/        Certificates used by local unit-test servers
test/types/           Strict TypeScript consumer checks
```

`npm test` explicitly runs `test/unit/*.test.js`. Running `node --test` directly also discovers the integration suite.

## Integration tests

The integration suite is read-only and is skipped unless `WASABI_RPC_URL` is set. It calls `getstatus` and an unknown RPC method to verify successful response envelopes, Basic Authentication and both JSON-RPC error modes.

Enter credentials interactively in Bash so they are not stored in shell history:

```sh
read -r -p 'RPC URL: ' WASABI_RPC_URL
read -r -p 'RPC username: ' WASABI_RPC_USERNAME
read -r -s -p 'RPC password: ' WASABI_RPC_PASSWORD
printf '\n'
export WASABI_RPC_URL WASABI_RPC_USERNAME WASABI_RPC_PASSWORD
npm run test:integration
```

If `WASABI_RPC_URL` is set, both credential variables are required. Invalid configuration and connection failures fail the suite rather than skipping it. Each request has a 10-second timeout and no wallet needs to be loaded.

The integration test connects directly to the configured URL. When the test environment requires a SOCKS5 proxy or custom TLS, use a local test setup rather than committing certificates or credentials to the repository.

## Package verification

Inspect the files npm will publish:

```sh
npm pack --dry-run
```

The package allowlist includes `src/`, so declarations and runtime files are published without tests or development configuration.

To install and import the generated tarball as a consumer, create a temporary directory, install the tarball and run an ESM import smoke test:

```sh
package_dir="$(mktemp -d)"
consumer_dir="$(mktemp -d)"
tarball="$(npm pack --silent --pack-destination "$package_dir")"
cd "$consumer_dir"
npm init --yes >/dev/null
npm install --no-audit --no-fund "$package_dir/$tarball"
node --input-type=module --eval "import Wasabi, { WasabiClient } from 'wasabi-api-node'; if (Wasabi !== WasabiClient) process.exit(1)"
```

## Continuous integration

GitHub Actions runs:

* Offline unit tests and TypeScript checks on Node.js 22, 24 and 26.
* A packed-installation smoke test on Node.js 22, verifying ESM installation and both client exports.

Live Wasabi tests are excluded because they require a configured RPC server.

## Releases

Update the version in `package.json` and regenerate `package-lock.json`, run all offline checks, review `npm pack --dry-run`, and run the integration suite against a disposable Wasabi instance when available. Create the release tag and GitHub release from the reviewed commit, then publish the verified package with npm.

Release notes are published through GitHub Releases; a separate changelog is not maintained.
