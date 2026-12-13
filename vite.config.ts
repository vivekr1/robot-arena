import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, Plugin } from 'vite';

function walkDir(dir: string, extFilter?: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkDir(full, extFilter));
    } else if (!extFilter || entry.name.endsWith(extFilter)) {
      results.push(full);
    }
  }
  return results;
}

function collectUsedPublicFiles(rootDir: string, publicDir: string): Set<string> {
  const used = new Set<string>();
  const addIfExists = (relPath: string) => {
    const clean = relPath.replace(/^\/+/, '');
    if (!clean) return;
    const full = path.join(publicDir, clean);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      used.add(clean);
    }
  };

  // Scan index.html for root-relative public files (e.g. /favicon.svg)
  const indexHtml = path.join(rootDir, 'index.html');
  if (fs.existsSync(indexHtml)) {
    const html = fs.readFileSync(indexHtml, 'utf8');
    for (const m of html.matchAll(/(?:href|src)=["']\/([^"']+)["']/g)) {
      addIfExists(m[1]);
    }
  }

  // Scan src/**/*.ts for referenced assets
  const srcFiles = walkDir(path.join(rootDir, 'src'), '.ts');
  for (const file of srcFiles) {
    const text = fs.readFileSync(file, 'utf8');

    // Direct /assets/... or ${import.meta.env.BASE_URL}assets/... file paths
    for (const m of text.matchAll(/(?:["'`]|BASE_URL\})(assets\/[^"'`\s$]+)["'`]/g)) {
      addIfExists(m[1]);
    }

    // Textures loaded via loadTexture('file.png', ...) or tex: 'file.png'
    for (const m of text.matchAll(/(?:loadTexture\(|tex:\s*)["']([^"']+\.png)["']/g)) {
      addIfExists(`assets/textures/PNG/${m[1]}`);
    }

    // Robot OBJ + MTL
    for (const m of text.matchAll(/["']([^"']+\.(?:obj|mtl))["']/g)) {
      addIfExists(`assets/robot/OBJ/${m[1]}`);
    }

    // Gun tier models via modelName: '...'
    for (const m of text.matchAll(/modelName:\s*["']([^"']+)["']/g)) {
      addIfExists(`assets/guns/OBJ/${m[1]}.obj`);
      addIfExists(`assets/guns/OBJ/${m[1]}.mtl`);
    }
  }

  // Also include any texture maps referenced inside copied .mtl files
  for (const rel of Array.from(used)) {
    if (!rel.endsWith('.mtl')) continue;
    const mtlDir = path.posix.dirname(rel);
    const mtlText = fs.readFileSync(path.join(publicDir, rel), 'utf8');
    for (const m of mtlText.matchAll(/^\s*map_\w+\s+(.+)$/gm)) {
      addIfExists(path.posix.join(mtlDir, m[1].trim()));
    }
  }

  return used;
}

function copyUsedPublicAssets(): Plugin {
  let rootDir = process.cwd();
  let outDir = 'dist';

  return {
    name: 'copy-used-public-assets',
    apply: 'build',
    configResolved(config) {
      rootDir = config.root;
      outDir = config.build.outDir;
    },
    closeBundle() {
      const publicDir = path.join(rootDir, 'public');
      const distDir = path.resolve(rootDir, outDir);
      const used = collectUsedPublicFiles(rootDir, publicDir);

      let totalBytes = 0;
      for (const rel of used) {
        const src = path.join(publicDir, rel);
        const dest = path.join(distDir, rel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(src, dest);
        totalBytes += fs.statSync(src).size;
      }

      const mb = (totalBytes / (1024 * 1024)).toFixed(2);
      console.log(`[copy-used-public-assets] Copied ${used.size} used public files (${mb} MB) to ${outDir}/`);
    },
  };
}


export default defineConfig({
  base: '/robot-arena/',
  build: {
    copyPublicDir: false, 
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
  plugins: [copyUsedPublicAssets()],  
});
