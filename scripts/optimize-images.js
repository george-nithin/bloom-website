import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { SITE_CONFIG } from '../config/site-config.js';
import { validateMediaUrl } from './lib/media-validator.js';

const execFileAsync = promisify(execFile);

/**
 * Download and optimize a validated public image locally to avoid
 * ongoing Supabase Storage bandwidth consumption and improve CWV.
 */
export async function optimizeArticleImage(rawUrl, slug, seenHashes = new Map()) {
  const check = validateMediaUrl(rawUrl);
  if (!check.valid) {
    return { ok: false, reason: check.reason };
  }
  if (check.isLocal) {
    return { ok: true, localPath: check.url, width: 1200, height: 750 };
  }

  await fs.mkdir(SITE_CONFIG.paths.assetsImagesDir, { recursive: true });
  const isSvg = check.url.toLowerCase().endsWith('.svg');
  const ext = isSvg ? 'svg' : 'jpg';
  const targetFile = path.join(SITE_CONFIG.paths.assetsImagesDir, `${slug}.${ext}`);
  const publicPath = `/assets/images/articles/${slug}.${ext}`;

  try {
    const res = await fetch(check.url);
    if (!res.ok) {
      return { ok: false, reason: `HTTP ${res.status}` };
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const svgDetected = isSvg || contentType.includes('image/svg+xml');
    const finalExt = svgDetected ? 'svg' : 'jpg';
    const finalTarget = path.join(SITE_CONFIG.paths.assetsImagesDir, `${slug}.${finalExt}`);
    const finalPublicPath = `/assets/images/articles/${slug}.${finalExt}`;

    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    const hash = crypto.createHash('sha256').update(buf).digest('hex');

    if (seenHashes.has(hash)) {
      return { ok: true, localPath: seenHashes.get(hash), duplicateOf: seenHashes.get(hash), width: 1200, height: 750 };
    }

    if (svgDetected) {
      const svgText = buf.toString('utf8').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son[a-z]+\s*=\s*["'][^"']*["']/gi, '');
      await fs.writeFile(finalTarget, svgText, 'utf8');
      seenHashes.set(hash, finalPublicPath);
      return { ok: true, localPath: finalPublicPath, width: 1200, height: 750 };
    }

    const tmpFile = path.join(SITE_CONFIG.paths.assetsImagesDir, `${slug}.orig`);
    await fs.writeFile(tmpFile, buf);

    let width = 1200;
    let height = 750;

    // Use macOS `sips` if available to resize/convert to optimized JPEG without extra deps
    try {
      await execFileAsync('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', '-Z', '1200', tmpFile, '--out', finalTarget]);
      const { stdout } = await execFileAsync('/usr/bin/sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', finalTarget]);
      const wMatch = stdout.match(/pixelWidth:\s*(\d+)/);
      const hMatch = stdout.match(/pixelHeight:\s*(\d+)/);
      if (wMatch) width = Number(wMatch[1]);
      if (hMatch) height = Number(hMatch[1]);
      await fs.unlink(tmpFile).catch(() => {});
    } catch {
      await fs.rename(tmpFile, finalTarget);
    }

    seenHashes.set(hash, finalPublicPath);
    return { ok: true, localPath: finalPublicPath, width, height };
  } catch (err) {
    return { ok: false, reason: err.message };
  }
}
