import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { ProxyAgent, fetch as undiciFetch } from 'undici';
import { SocksProxyAgent } from 'socks-proxy-agent';
import nodeFetch from 'node-fetch';

const envFile = process.env.ENV_FILE || '/var/www/yadakimoon/.env';
if (fs.existsSync(envFile)) dotenv.config({ path: envFile });

const apiKey = process.env.GEMINI_API_KEY?.trim();
const model = process.env.GEMINI_MODEL?.trim() || 'models/gemini-2.5-flash-lite';
const proxyUrl =
  process.env.GEMINI_PROXY_URL?.trim() ||
  process.env.HTTPS_PROXY?.trim() ||
  process.env.HTTP_PROXY?.trim() ||
  process.env.ALL_PROXY?.trim() ||
  '';

if (!apiKey) {
  console.error('GEMINI_API_KEY is missing');
  process.exit(1);
}

let proxyFetch;
if (proxyUrl) {
  const parsed = new URL(proxyUrl);
  if (parsed.protocol.startsWith('socks')) {
    const agent = new SocksProxyAgent(proxyUrl);
    proxyFetch = (input, init) => nodeFetch(input, { ...init, agent });
  } else {
    const dispatcher = new ProxyAgent(proxyUrl);
    proxyFetch = (input, init) => undiciFetch(input, { ...init, dispatcher });
  }
}

const ai = new GoogleGenAI({
  apiKey,
  httpOptions: proxyFetch ? { fetch: proxyFetch } : undefined,
});

try {
  const response = await ai.models.generateContent({
    model,
    contents: 'Reply with OK only.',
  });
  console.log(JSON.stringify({
    ok: true,
    model,
    proxyConfigured: Boolean(proxyUrl),
    proxyProtocol: proxyUrl ? new URL(proxyUrl).protocol : null,
    textPresent: Boolean(response.text),
  }));
} catch (error) {
  const status = Number(error?.status || error?.code || 0);
  console.error(JSON.stringify({
    ok: false,
    model,
    proxyConfigured: Boolean(proxyUrl),
    proxyProtocol: proxyUrl ? new URL(proxyUrl).protocol : null,
    status,
    errorType: error instanceof Error ? error.name : 'UnknownError',
  }));
  process.exit(1);
}
