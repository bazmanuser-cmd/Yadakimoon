import fs from 'node:fs';
import net from 'node:net';
import crypto from 'node:crypto';
import mysql from 'mysql2/promise';

function parseFlag(value) {
  if (value === undefined || value === '') return undefined;
  return value === 'true' || value === '1';
}

function readTextFile(path, label) {
  try {
    return fs.readFileSync(path, 'utf8');
  } catch (error) {
    throw new Error(`${label} cannot be read (${path}): ${error.code || error.message}`);
  }
}

function readServerPublicKey(path) {
  const pem = readTextFile(path, 'DB_SERVER_PUBLIC_KEY_PATH');
  const trimmed = pem.trim();
  if (!trimmed.startsWith('-----BEGIN PUBLIC KEY-----') || !trimmed.includes('-----END PUBLIC KEY-----')) {
    throw new Error('DB_SERVER_PUBLIC_KEY_PATH must point to a PEM-encoded public key (-----BEGIN PUBLIC KEY-----). Private keys are not accepted.');
  }
  let key;
  try {
    key = crypto.createPublicKey(pem);
  } catch {
    throw new Error('DB_SERVER_PUBLIC_KEY_PATH contains an invalid public key');
  }
  if (key.asymmetricKeyType !== 'rsa') {
    throw new Error('DB_SERVER_PUBLIC_KEY_PATH must be an RSA public key (required by MySQL caching_sha2_password)');
  }
  return pem;
}

function readSslCa(env) {
  if (env.DB_SSL_CA) return env.DB_SSL_CA;
  if (env.DB_SSL_CA_PATH) return readTextFile(env.DB_SSL_CA_PATH, 'DB_SSL_CA_PATH');
  return '';
}

export function resolveDatabaseConfig(env = process.env) {
  const sslRaw = env.DB_SSL !== undefined ? parseFlag(env.DB_SSL) : parseFlag(env.MYSQL_SSL);
  const ssl = sslRaw === undefined ? true : sslRaw;
  const serverPublicKeyPath = (env.DB_SERVER_PUBLIC_KEY_PATH || '').trim();
  const serverPublicKey = serverPublicKeyPath ? readServerPublicKey(serverPublicKeyPath) : '';
  const sslServername = (env.DB_SSL_SERVERNAME || '').trim();
  if (env.DATABASE_URL) {
    const url = new URL(env.DATABASE_URL);
    if (url.protocol !== 'mysql:' && url.protocol !== 'mariadb:') {
      throw new Error('DATABASE_URL must use mysql:// or mariadb://');
    }
    return {
      host: url.hostname,
      port: Number(url.port || 3306),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.replace(/^\/+/, '')),
      ssl,
      sslCa: readSslCa(env),
      sslServername,
      serverPublicKey,
      connectionLimit: Number(env.DB_CONNECTION_LIMIT || 10),
      queueLimit: Number(env.DB_QUEUE_LIMIT || 50),
      connectTimeoutMs: Number(env.DB_CONNECT_TIMEOUT_MS || 10_000),
    };
  }

  return {
    host: env.DB_HOST || env.MYSQL_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || env.MYSQL_PORT || 3306),
    user: env.DB_USER || env.MYSQL_USER || 'yadakimoon',
    password: env.DB_PASSWORD || env.MYSQL_PASSWORD || '',
    database: (env.DB_NAME || env.MYSQL_DATABASE || 'yadakimoon').replace(/[^a-zA-Z0-9_]/g, ''),
    ssl,
    sslCa: readSslCa(env),
    sslServername,
    serverPublicKey,
    connectionLimit: Number(env.DB_CONNECTION_LIMIT || 10),
    queueLimit: Number(env.DB_QUEUE_LIMIT || 50),
    connectTimeoutMs: Number(env.DB_CONNECT_TIMEOUT_MS || 10_000),
  };
}

export function validateDatabaseConfig(config) {
  if (!config.host || !config.user || !config.database) {
    throw new Error('DB_HOST, DB_USER and DB_NAME are required');
  }
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    throw new Error('DB_PORT must be between 1 and 65535');
  }
  if (!Number.isInteger(config.connectionLimit) || config.connectionLimit < 1) {
    throw new Error('DB_CONNECTION_LIMIT must be a positive integer');
  }
  if (!Number.isInteger(config.queueLimit) || config.queueLimit < 1) {
    throw new Error('DB_QUEUE_LIMIT must be a positive integer');
  }
  if (config.ssl) {
    const isIpOrLoopback =
      net.isIP(config.host) ||
      config.host === 'localhost' ||
      config.host === '127.0.0.1' ||
      config.host === '::1';
    if (!config.sslCa && isIpOrLoopback) {
      throw new Error('TLS requires a trusted CA certificate (DB_SSL_CA or DB_SSL_CA_PATH) for IP and localhost hosts');
    }
  } else if (!config.serverPublicKey) {
    throw new Error('MySQL authentication requires TLS (DB_SSL=true) or a trusted RSA public key (DB_SERVER_PUBLIC_KEY_PATH)');
  }
}

export function createPoolOptions(config) {
  const options = {
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    waitForConnections: true,
    connectionLimit: config.connectionLimit,
    queueLimit: config.queueLimit,
    connectTimeout: config.connectTimeoutMs,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10_000,
    charset: 'utf8mb4',
  };
  if (config.serverPublicKey) {
    options.serverPublicKey = config.serverPublicKey;
  }
  if (config.ssl) {
    options.ssl = {
      rejectUnauthorized: true,
      ...(config.sslCa ? { ca: config.sslCa } : {}),
      ...(config.sslServername ? { servername: config.sslServername } : {}),
    };
  }
  return options;
}

export function createDatabasePool(config) {
  validateDatabaseConfig(config);
  return mysql.createPool(createPoolOptions(config));
}

export function databaseConfigSummary(config) {
  return {
    host: config.host,
    port: config.port,
    user: config.user,
    database: config.database,
    ssl: config.ssl,
    sslServername: config.sslServername || '',
    serverPublicKeyConfigured: Boolean(config.serverPublicKey),
    connectionLimit: config.connectionLimit,
    connectTimeoutMs: config.connectTimeoutMs,
  };
}

export function formatDatabaseError(error, config) {
  const code = error?.code || 'UNKNOWN';
  const target = `${config.host}:${config.port}/${config.database}`;
  if (code === 'ECONNREFUSED') return `DATABASE_UNAVAILABLE: MySQL refused the connection at ${target}. Confirm the service is listening and DB_HOST/DB_PORT are correct.`;
  if (code === 'ENOTFOUND') return `DATABASE_UNAVAILABLE: MySQL host could not be resolved (${config.host}). Check DB_HOST/DATABASE_URL.`;
  if (code === 'ETIMEDOUT' || code === 'PROTOCOL_CONNECTION_LOST' || code === 'ECONNRESET') return `CONNECTION_TIMEOUT: MySQL connection failed or timed out at ${target}. Check network, firewall and DB_CONNECT_TIMEOUT_MS.`;
  if (code === 'ER_ACCESS_DENIED_ERROR') return `AUTHENTICATION_FAILED: MySQL rejected user "${config.user}" on ${target}. Verify the database account credentials and its authentication plugin.`;
  if (code === 'ER_BAD_DB_ERROR') return `MySQL database does not exist: ${config.database}.`;
  if (code === 'ER_PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED' || /PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED/.test(String(error?.message || ''))) {
    return `AUTHENTICATION_FAILED: MySQL requires verified TLS (DB_SSL=true) or a trusted server public key (DB_SERVER_PUBLIC_KEY_PATH) for this account. Public-key retrieval is intentionally disabled.`;
  }
  if (/CERT|TLS|SSL/i.test(code)) {
    return `TLS_VERIFICATION_FAILED: MySQL TLS verification failed at ${target}. Verify the server certificate and DB_SSL_CA.`;
  }
  return `DATABASE_UNAVAILABLE: MySQL error ${code} at ${target}. Check database availability and server logs.`;
}

export async function checkDatabaseConnection(pool) {
  const [[row]] = await pool.query('SELECT VERSION() AS version');
  return { ok: true, version: String(row?.version || 'unknown') };
}
