import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const committedCertPath = fileURLToPath(new URL('../fixtures/proxy-cert.pem', import.meta.url))
const committedKeyPath = fileURLToPath(new URL('../fixtures/proxy-key.pem', import.meta.url))

const loadFixture = function loadFixture(certPath, keyPath) {
  return {
    cert: readFileSync(certPath),
    certPath,
    key: readFileSync(keyPath)
  }
}

const createFixture = function createFixture() {
  const directory = mkdtempSync(join(tmpdir(), 'wasabi-api-node-tls-'))
  const certPath = join(directory, 'cert.pem')
  const keyPath = join(directory, 'key.pem')

  try {
    execFileSync('openssl', [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-sha256',
      '-days',
      '1',
      '-subj',
      '/CN=rpc.test.invalid',
      '-addext',
      'basicConstraints=critical,CA:TRUE',
      '-addext',
      'keyUsage=critical,keyCertSign,digitalSignature,keyEncipherment',
      '-addext',
      'subjectAltName=DNS:rpc.test.invalid,DNS:localhost,IP:127.0.0.1',
      '-keyout',
      keyPath,
      '-out',
      certPath
    ], { stdio: 'pipe' })
  } catch (cause) {
    rmSync(directory, { recursive: true, force: true })
    throw new Error('Test TLS certificate could not be loaded or generated with openssl', { cause })
  }

  process.once('exit', () => {
    rmSync(directory, { recursive: true, force: true })
  })
  return loadFixture(certPath, keyPath)
}

export const tlsFixture = existsSync(committedCertPath) && existsSync(committedKeyPath)
  ? loadFixture(committedCertPath, committedKeyPath)
  : createFixture()
