import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import multer from "multer";
import { v4 as uuidv4 } from "uuid";
import { createServer as createViteServer } from "vite";
import { WebSocketServer, WebSocket } from "ws";
import { Client as SshClient } from "ssh2";
import { getDb, createDatabaseSnapshot, listAvailableSnapshots } from "./src/db.ts";
import { getActualDomain, getDomainBrand, getSubdomainAppSlug, isRegionalCountryDomain, isLocalOrSelfHostedHost } from "./src/utils/domain.ts";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";
import compression from "compression";

const app = express();
app.set("trust proxy", 1);
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const JWT_SECRET =
  process.env.JWT_SECRET && process.env.JWT_SECRET.trim()
    ? process.env.JWT_SECRET.trim()
    : crypto.randomBytes(32).toString("hex");

const UPLOADS_DIR = path.join(process.cwd(), "uploads");
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Serve immutable UUID-named background images & videos BEFORE compression() for zero-copy HTTP 206 byte-range streaming
app.use("/uploads", express.static(UPLOADS_DIR, {
  maxAge: '365d',
  immutable: true,
  etag: true,
  lastModified: true,
  acceptRanges: true,
  setHeaders: (res) => {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }
}));

app.use(compression({
  filter: (req, res) => {
    if (req.path.startsWith('/uploads/') || req.path.startsWith('/backgrounds/')) {
      return false;
    }
    return compression.filter(req, res);
  }
}));
app.use(express.json({ limit: '250mb' }));
app.use(express.urlencoded({ limit: '250mb', extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(process.cwd(), "public"), {
  maxAge: '7d',
  etag: true,
  acceptRanges: true,
}));

// Load verified icon catalogs for Simple Icons, Dashboard Icons, Homarr Labs, and Selfh.st
const dashIconsPath = path.join(process.cwd(), "src/data/dashboard-icons-list.json");
const simpleIconsPath = path.join(process.cwd(), "src/data/simple-icons-list.json");
const homarrIconsPath = path.join(process.cwd(), "src/data/homarr-icons-list.json");
const selfhstIconsPath = path.join(process.cwd(), "src/data/selfhst-icons-list.json");

let dashIconsList: string[] = [];
let simpleIconsList: string[] = [];
let homarrIconsList: string[] = [];
let selfhstIconsList: string[] = [];

let dashIconsSet = new Set<string>();
let simpleIconsSet = new Set<string>();
let homarrIconsSet = new Set<string>();
let selfhstIconsSet = new Set<string>();

try {
  if (fs.existsSync(dashIconsPath)) {
    dashIconsList = JSON.parse(fs.readFileSync(dashIconsPath, "utf-8"));
    dashIconsSet = new Set(dashIconsList.map(s => s.toLowerCase()));
  }
  if (fs.existsSync(simpleIconsPath)) {
    simpleIconsList = JSON.parse(fs.readFileSync(simpleIconsPath, "utf-8"));
    simpleIconsSet = new Set(simpleIconsList.map(s => s.toLowerCase()));
  }
  if (fs.existsSync(homarrIconsPath)) {
    homarrIconsList = JSON.parse(fs.readFileSync(homarrIconsPath, "utf-8"));
    homarrIconsSet = new Set(homarrIconsList.map(s => s.toLowerCase()));
  }
  if (fs.existsSync(selfhstIconsPath)) {
    selfhstIconsList = JSON.parse(fs.readFileSync(selfhstIconsPath, "utf-8"));
    selfhstIconsSet = new Set(selfhstIconsList.map(s => s.toLowerCase()));
  }
} catch (e) {
  console.error("Error reading icon catalogs:", e);
}

// Fetch official high-res brand logos from Wikipedia / Wikimedia Commons
async function getWikimediaLogos(term: string): Promise<string[]> {
  if (!term || term.trim().length < 3) return [];
  const clean = term.replace(/[^a-zA-Z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean || clean.length < 3) return [];

  const queries = [clean];

  const results: string[] = [];
  const junkWords = [
    'commons', 'symbol', 'share', 'arrow', 'ambox', 'flag', 'question', 'edit', 
    'disambig', 'portal', 'wikidata', 'wikimedia', 'wiktionary', 'wikipedia',
    'wikiquote', 'wikisource', 'wikibooks', 'wikinews', 'wikiversity', 'wikivoyage',
    'stub', 'padlock', 'copyright', 'free-software-license', 'license', 'fools', 'screenshot',
    'script', 'alphabet', 'character', 'font', 'multilingual', 'portrait', 'photo', 'building', 'map'
  ];

  for (const q of queries) {
    try {
      // Check primary infobox pageimage ONLY for the exact topic and require logo/icon/vector naming
      const pageUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(q)}&prop=pageimages&pithumbsize=500&format=json`;
      const pageRes = await fetch(pageUrl, { 
        headers: { 'User-Agent': 'StartarrDashboard/1.0 (https://github.com/highkick05/startarr; contact@startarr.app)' }, 
        signal: AbortSignal.timeout(2500) 
      });
      if (pageRes.ok) {
        const pageData: any = await pageRes.json();
        const pages = pageData.query?.pages || {};
        for (const pid of Object.keys(pages)) {
          if (pid !== '-1' && pages[pid].thumbnail?.source) {
            const src = pages[pid].thumbnail.source;
            const lowerSrc = src.toLowerCase();
            const looksLikeLogo =
              lowerSrc.includes('logo') ||
              lowerSrc.includes('.svg') ||
              lowerSrc.includes('icon') ||
              lowerSrc.includes('wordmark') ||
              lowerSrc.includes('emblem');
            if (looksLikeLogo && !junkWords.some(j => lowerSrc.includes(j)) && !results.includes(src)) {
              results.push(src);
            }
          }
        }
      }
    } catch {}
  }
  return results;
}

async function getVerifiedWalkxcode(slug: string) {
  if (!slug || !slug.trim()) return [];
  const trimmed = slug.trim();
  const candidates = new Set<string>();
  const dashed = trimmed.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  const squished = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (dashed && (dashed.length >= 2 || dashed === 'x')) candidates.add(dashed);
  if (squished && (squished.length >= 2 || squished === 'x')) candidates.add(squished);

  // 1. Instant check against local dashboard-icons catalog
  for (const sanitized of candidates) {
    if (dashIconsSet.has(sanitized)) {
      return [
        `https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/svg/${sanitized}.svg`,
        `https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/${sanitized}.png`
      ];
    }
  }

  // 2. Network HEAD check for exact slug only
  for (const sanitized of candidates) {
    try {
      const svgUrl = `https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/svg/${sanitized}.svg`;
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), 1200);
      const res = await fetch(svgUrl, { method: 'HEAD', signal: controller.signal });
      clearTimeout(id);
      
      if (res.ok) {
        return [svgUrl, `https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/${sanitized}.png`];
      }
    } catch (e) {
      // ignore
    }
  }
  return [];
}

function searchVerifiedIcons(query: string, limit = 40, exactOnly = false): string[] {
  if (!query || !query.trim()) return [];
  const q = query.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  const qClean = q.replace(/[^a-z0-9]/g, '');
  if (!q) return [];
  
  const results: string[] = [];
  const monoResults: string[] = [];
  const seen = new Set<string>();

  const addDash = (item: string) => {
    const svgUrl = `https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/svg/${item}.svg`;
    if (!seen.has(svgUrl)) {
      seen.add(svgUrl);
      results.push(svgUrl);
    }
    const pngUrl = `https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/${item}.png`;
    if (!seen.has(pngUrl)) {
      seen.add(pngUrl);
      results.push(pngUrl);
    }
  };

  const addHomarr = (item: string) => {
    const svgUrl = `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/${item}.svg`;
    if (!seen.has(svgUrl)) {
      seen.add(svgUrl);
      results.push(svgUrl);
    }
    const pngUrl = `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/${item}.png`;
    if (!seen.has(pngUrl)) {
      seen.add(pngUrl);
      results.push(pngUrl);
    }
  };

  const addSelfhst = (item: string) => {
    const svgUrl = `https://cdn.jsdelivr.net/gh/selfhst/icons/svg/${item}.svg`;
    if (!seen.has(svgUrl)) {
      seen.add(svgUrl);
      results.push(svgUrl);
    }
    const pngUrl = `https://cdn.jsdelivr.net/gh/selfhst/icons/png/${item}.png`;
    if (!seen.has(pngUrl)) {
      seen.add(pngUrl);
      results.push(pngUrl);
    }
  };

  const addSimple = (item: string) => {
    // 1. Official Brand Color vector (priority HQ colored)
    const colorUrl = `https://cdn.simpleicons.org/${item}`;
    if (!seen.has(colorUrl)) {
      seen.add(colorUrl);
      results.push(colorUrl);
    }
    // 2. High-contrast White vector (custom variant)
    const whiteUrl = `https://cdn.simpleicons.org/${item}/white`;
    if (!seen.has(whiteUrl)) {
      seen.add(whiteUrl);
      monoResults.push(whiteUrl);
    }
    // 3. Black vector (custom variant)
    const blackUrl = `https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/${item}.svg`;
    if (!seen.has(blackUrl)) {
      seen.add(blackUrl);
      monoResults.push(blackUrl);
    }
  };

  // Tier 1: Exact matches (e.g. q === '1337x', 'espn', or normalized exact slug)
  const isExactMatch = (item: string) => {
    const lower = item.toLowerCase();
    if (lower === q) return true;
    if (qClean.length >= 2 && lower.replace(/[^a-z0-9]/g, '') === qClean) return true;
    return false;
  };
  for (const item of homarrIconsList) {
    if (isExactMatch(item)) addHomarr(item);
  }
  for (const item of selfhstIconsList) {
    if (isExactMatch(item)) addSelfhst(item);
  }
  for (const item of dashIconsList) {
    if (isExactMatch(item)) addDash(item);
  }
  for (const item of simpleIconsList) {
    if (isExactMatch(item)) addSimple(item);
  }

  if (exactOnly) {
    return [...results, ...monoResults].slice(0, limit);
  }

  // Tier 2: Slug starts with query as prefix (e.g. 'nba-' or 'nba_')
  for (const item of homarrIconsList) {
    const s = item.toLowerCase();
    if (s.startsWith(q + '-') || s.startsWith(q + '_')) addHomarr(item);
  }
  for (const item of selfhstIconsList) {
    const s = item.toLowerCase();
    if (s.startsWith(q + '-') || s.startsWith(q + '_')) addSelfhst(item);
  }
  for (const item of dashIconsList) {
    const s = item.toLowerCase();
    if (s.startsWith(q + '-') || s.startsWith(q + '_')) addDash(item);
  }
  for (const item of simpleIconsList) {
    const s = item.toLowerCase();
    if (s.startsWith(q + '-') || s.startsWith(q + '_')) addSimple(item);
  }

  // Tier 3: Word token exact match (e.g. 'espn-nba' has token 'nba')
  for (const item of homarrIconsList) {
    const tokens = item.toLowerCase().replace(/_/g, '-').split('-');
    if (tokens.includes(q)) addHomarr(item);
  }
  for (const item of selfhstIconsList) {
    const tokens = item.toLowerCase().replace(/_/g, '-').split('-');
    if (tokens.includes(q)) addSelfhst(item);
  }
  for (const item of dashIconsList) {
    const tokens = item.toLowerCase().replace(/_/g, '-').split('-');
    if (tokens.includes(q)) addDash(item);
  }
  for (const item of simpleIconsList) {
    const tokens = item.toLowerCase().replace(/_/g, '-').split('-');
    if (tokens.includes(q)) addSimple(item);
  }

  // Tier 4: Token prefix match for search length >= 3
  if (q.length >= 3 && results.length < limit) {
    for (const item of homarrIconsList) {
      const tokens = item.toLowerCase().replace(/_/g, '-').split('-');
      if (tokens.some(t => t.startsWith(q))) {
        addHomarr(item);
        if (results.length >= limit) break;
      }
    }
    for (const item of selfhstIconsList) {
      const tokens = item.toLowerCase().replace(/_/g, '-').split('-');
      if (tokens.some(t => t.startsWith(q))) {
        addSelfhst(item);
        if (results.length >= limit) break;
      }
    }
    for (const item of dashIconsList) {
      const tokens = item.toLowerCase().replace(/_/g, '-').split('-');
      if (tokens.some(t => t.startsWith(q))) {
        addDash(item);
        if (results.length >= limit) break;
      }
    }
    for (const item of simpleIconsList) {
      const tokens = item.toLowerCase().replace(/_/g, '-').split('-');
      if (tokens.some(t => t.startsWith(q))) {
        addSimple(item);
        if (results.length >= limit) break;
      }
    }
  }

  // Tier 5: Whole slug starts with query for longer queries (length >= 4)
  if (q.length >= 4 && results.length < limit) {
    for (const item of homarrIconsList) {
      if (item.toLowerCase().startsWith(q)) {
        addHomarr(item);
        if (results.length >= limit) break;
      }
    }
    for (const item of selfhstIconsList) {
      if (item.toLowerCase().startsWith(q)) {
        addSelfhst(item);
        if (results.length >= limit) break;
      }
    }
    for (const item of dashIconsList) {
      if (item.toLowerCase().startsWith(q)) {
        addDash(item);
        if (results.length >= limit) break;
      }
    }
    for (const item of simpleIconsList) {
      if (item.toLowerCase().startsWith(q)) {
        addSimple(item);
        if (results.length >= limit) break;
      }
    }
  }

  // Always return HQ coloured logos first, then white/black custom variants
  return [...results, ...monoResults].slice(0, limit);
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 250 * 1024 * 1024 } });

const SESSION_MAX_AGE_SEC = 7 * 24 * 3600;

function setSessionCookie(res: express.Response, token: string) {
  res.setHeader(
    "Set-Cookie",
    `token=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=${SESSION_MAX_AGE_SEC}`
  );
}

function clearSessionCookie(res: express.Response) {
  res.setHeader("Set-Cookie", [
    "token=; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=0",
    "token=; HttpOnly; Path=/; Max-Age=0"
  ]);
}

function isValidCookieMutationOrigin(req: express.Request): boolean {
  if (req.headers["x-requested-with"] === "XMLHttpRequest") {
    return true;
  }
  const originHeader = req.headers.origin;
  if (!originHeader) return false;
  try {
    const originHost = new URL(originHeader).host.toLowerCase();
    const expectedHost = String(req.headers["x-forwarded-host"] || req.headers.host || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

// Strict Auth Middleware — always requires a valid signed token for an existing user
async function requireAuth(req: any, res: any, next: any) {
  const bearerHeader = req.headers.authorization;
  const bearerToken =
    typeof bearerHeader === "string" && /^Bearer\s+/i.test(bearerHeader)
      ? bearerHeader.replace(/^Bearer\s+/i, "").trim()
      : "";
  const cookieToken = typeof req.cookies?.token === "string" ? req.cookies.token.trim() : "";

  const isStateChanging = ["POST", "PUT", "PATCH", "DELETE"].includes(String(req.method || "").toUpperCase());
  if (!bearerToken && cookieToken && isStateChanging && !isValidCookieMutationOrigin(req)) {
    return res.status(403).json({ error: "Invalid request origin" });
  }

  const candidateTokens = [bearerToken, cookieToken].filter(Boolean);
  if (candidateTokens.length === 0) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const db = await getDb();
  for (const candidate of candidateTokens) {
    try {
      const decoded = jwt.verify(candidate, JWT_SECRET) as any;
      if (decoded && decoded.userId !== undefined && decoded.userId !== null) {
        const existingUser = await db.get("SELECT id FROM users WHERE id = ?", [decoded.userId]);
        if (existingUser) {
          req.userId = existingUser.id;
          return next();
        }
      }
    } catch {
      // Try next token source if present
    }
  }

  return res.status(401).json({ error: "Unauthorized" });
}

// Public auth status check so login screen can default to Create Account on brand-new installs
app.get("/api/auth/status", async (_req, res) => {
  try {
    const db = await getDb();
    const row = await db.get("SELECT COUNT(*) as cnt FROM users");
    const count = Number(row?.cnt || 0);
    res.json({ hasUsers: count > 0 });
  } catch {
    res.json({ hasUsers: true });
  }
});

// Auth Routes
app.post("/api/auth/register", async (req, res) => {
  const rawUsername = typeof req.body?.username === "string" ? req.body.username.trim() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!rawUsername || !password) return res.status(400).json({ error: "Username and password are required" });
  if (password.length < 4) return res.status(400).json({ error: "Password must be at least 4 characters" });

  const db = await getDb();
  try {
    const hash = await bcrypt.hash(password, 10);
    const result = await db.run("INSERT INTO users (username, password_hash) VALUES (?, ?)", [rawUsername, hash]);
    const userId = result.lastID;

    // Default settings for new user profile
    await db.run(
      "INSERT INTO settings (user_id, active_background, tint_color, tint_opacity, ui_opacity, ui_blur, layout_size, shortcuts_json, show_recycle_bin, recycle_bin_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [userId, "/default-background.jpg", "#000000", 40, 50, 16, "medium", "[]", 0, "[]"]
    );

    const token = jwt.sign({ userId }, JWT_SECRET, { expiresIn: "7d" });
    setSessionCookie(res, token);
    res.json({ success: true, token, user: { id: userId, username: rawUsername } });
  } catch (err: any) {
    console.error("Register Error:", err);
    res.status(400).json({ error: "Username is already taken" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const rawUsername = typeof req.body?.username === "string" ? req.body.username.trim() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!rawUsername || !password) {
    return res.status(400).json({ error: "Username and password are required" });
  }

  const db = await getDb();
  const user = await db.get("SELECT * FROM users WHERE username = ? COLLATE NOCASE", [rawUsername]);

  if (!user) {
    return res.status(401).json({ error: "Invalid username or password" });
  }

  const match = await bcrypt.compare(password, user.password_hash);
  if (!match) {
    return res.status(401).json({ error: "Invalid username or password" });
  }

  const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: "7d" });
  setSessionCookie(res, token);
  res.json({ success: true, token, user: { id: user.id, username: user.username } });
});

app.post("/api/auth/logout", (_req, res) => {
  clearSessionCookie(res);
  res.json({ success: true });
});

app.get("/api/auth/me", requireAuth, async (req: any, res) => {
  const db = await getDb();
  const user = await db.get("SELECT id, username FROM users WHERE id = ?", [req.userId]);
  if (!user) {
    clearSessionCookie(res);
    return res.status(401).json({ error: "Unauthorized" });
  }
  const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: "7d" });
  setSessionCookie(res, token);
  res.json({ user, token });
});

// Settings & Shortcuts
app.get("/api/settings", requireAuth, async (req: any, res) => {
  const db = await getDb();
  const settings = await db.get("SELECT * FROM settings WHERE user_id = ?", [req.userId]);
  res.json(settings);
});

app.put("/api/settings", requireAuth, async (req: any, res) => {
  
  const { active_background, tint_color, tint_opacity, ui_opacity, ui_blur, layout_size, shortcuts_json, show_recycle_bin, recycle_bin_json } = req.body;
  const db = await getDb();
  
  // Ensure user has a settings row
  const row = await db.get("SELECT user_id FROM settings WHERE user_id = ?", [req.userId]);
  if (!row) {
    await db.run("INSERT INTO settings (user_id) VALUES (?)", [req.userId]);
  }

  // Update fields conditionally if they exist in req.body
  const updates: string[] = [];
  
  const values: any[] = [];
  
  if (active_background !== undefined) { updates.push("active_background = ?"); values.push(active_background); }
  if (tint_color !== undefined) { updates.push("tint_color = ?"); values.push(tint_color); }
  if (tint_opacity !== undefined) { updates.push("tint_opacity = ?"); values.push(tint_opacity); }
  if (ui_opacity !== undefined) { updates.push("ui_opacity = ?"); values.push(ui_opacity); }
  if (ui_blur !== undefined) { updates.push("ui_blur = ?"); values.push(ui_blur); }
  if (layout_size !== undefined) { updates.push("layout_size = ?"); values.push(layout_size); }
  if (shortcuts_json !== undefined) { updates.push("shortcuts_json = ?"); values.push(shortcuts_json); }
  if (show_recycle_bin !== undefined) { updates.push("show_recycle_bin = ?"); values.push(show_recycle_bin ? 1 : 0); }
  if (recycle_bin_json !== undefined) { updates.push("recycle_bin_json = ?"); values.push(recycle_bin_json); }
  
  if (updates.length > 0) {
    values.push(req.userId);
    await db.run(`UPDATE settings SET ${updates.join(', ')} WHERE user_id = ?`, values);
    // Auto-create snapshot when shortcuts change
    if (shortcuts_json !== undefined) {
      createDatabaseSnapshot('auto');
    }
  }
  
  res.json({ success: true });
});

// Full Dashboard Backup & Restore API
app.get("/api/backup/export", requireAuth, async (req: any, res) => {
  try {
    const db = await getDb();
    const user = await db.get("SELECT id, username FROM users WHERE id = ?", [req.userId]);
    const settings = await db.get("SELECT * FROM settings WHERE user_id = ?", [req.userId]);
    const backgrounds = await db.all("SELECT id, url, type, original_name, created_at FROM backgrounds WHERE user_id = ?", [req.userId]);
    const sshProfiles = await db.all("SELECT id, name, host, port, username, auth_type, created_at FROM ssh_profiles WHERE user_id = ?", [req.userId]);
    
    const backupData = {
      app: "Startarr",
      version: 1,
      exportedAt: new Date().toISOString(),
      user: user?.username || 'user',
      settings: settings || {},
      backgrounds: backgrounds || [],
      sshProfiles: sshProfiles || []
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="startarr-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json(backupData);
  } catch (err: any) {
    console.error("Export Backup Error:", err);
    res.status(500).json({ error: "Failed to export backup", details: err.message });
  }
});

app.post("/api/backup/restore", requireAuth, async (req: any, res) => {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ error: "Invalid backup format" });
    }

    const db = await getDb();
    // Create an automatic snapshot before restoring so user can revert
    await createDatabaseSnapshot('pre-restore');

    // Restore settings
    const settings = payload.settings || (payload.shortcuts_json ? payload : null);
    if (settings) {
      const row = await db.get("SELECT user_id FROM settings WHERE user_id = ?", [req.userId]);
      if (!row) {
        await db.run("INSERT INTO settings (user_id) VALUES (?)", [req.userId]);
      }
      
      const updates: string[] = [];
      const values: any[] = [];
      
      if (settings.active_background !== undefined) { updates.push("active_background = ?"); values.push(settings.active_background); }
      if (settings.tint_color !== undefined) { updates.push("tint_color = ?"); values.push(settings.tint_color); }
      if (settings.tint_opacity !== undefined) { updates.push("tint_opacity = ?"); values.push(settings.tint_opacity); }
      if (settings.ui_opacity !== undefined) { updates.push("ui_opacity = ?"); values.push(settings.ui_opacity); }
      if (settings.ui_blur !== undefined) { updates.push("ui_blur = ?"); values.push(settings.ui_blur); }
      if (settings.layout_size !== undefined) { updates.push("layout_size = ?"); values.push(settings.layout_size); }
      if (settings.shortcuts_json !== undefined) { 
        updates.push("shortcuts_json = ?"); 
        values.push(typeof settings.shortcuts_json === 'string' ? settings.shortcuts_json : JSON.stringify(settings.shortcuts_json)); 
      }
      if (settings.show_recycle_bin !== undefined) { updates.push("show_recycle_bin = ?"); values.push(settings.show_recycle_bin ? 1 : 0); }
      if (settings.recycle_bin_json !== undefined) { 
        updates.push("recycle_bin_json = ?"); 
        values.push(typeof settings.recycle_bin_json === 'string' ? settings.recycle_bin_json : JSON.stringify(settings.recycle_bin_json)); 
      }

      if (updates.length > 0) {
        values.push(req.userId);
        await db.run(`UPDATE settings SET ${updates.join(', ')} WHERE user_id = ?`, values);
      }
    }

    // Restore uploaded backgrounds metadata belonging to profile if present on disk
    if (Array.isArray(payload.backgrounds)) {
      const uploadsBase = path.resolve(UPLOADS_DIR);
      for (const bg of payload.backgrounds) {
        if (!bg || typeof bg.id !== "string") continue;
        const safeId = path.basename(bg.id);
        const resolvedBg = path.resolve(UPLOADS_DIR, safeId);
        if (!resolvedBg.startsWith(uploadsBase + path.sep) || !fs.existsSync(resolvedBg)) continue;
        const existingBg = await db.get("SELECT id FROM backgrounds WHERE id = ? AND user_id = ?", [safeId, req.userId]);
        if (!existingBg) {
          await db.run(
            "INSERT OR IGNORE INTO backgrounds (id, user_id, url, type, original_name, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            [safeId, req.userId, bg.url || `/uploads/${safeId}`, bg.type || "image", bg.original_name || safeId, Number(bg.created_at) || Date.now()]
          );
        }
      }
    }

    // Restore SSH connection profiles belonging to user
    if (Array.isArray(payload.sshProfiles)) {
      for (const prof of payload.sshProfiles) {
        if (!prof || !prof.name || !prof.host || !prof.username) continue;
        const profId = typeof prof.id === "string" && prof.id.trim() ? prof.id.trim() : uuidv4();
        const existingProf = await db.get("SELECT id FROM ssh_profiles WHERE id = ? AND user_id = ?", [profId, req.userId]);
        if (!existingProf) {
          await db.run(
            "INSERT OR IGNORE INTO ssh_profiles (id, user_id, name, host, port, username, auth_type, private_key, passphrase, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [
              profId,
              req.userId,
              String(prof.name),
              String(prof.host),
              Number(prof.port) || 22,
              String(prof.username),
              String(prof.auth_type || prof.authType || "password"),
              String(prof.private_key || prof.privateKey || ""),
              String(prof.passphrase || ""),
              Number(prof.created_at || prof.createdAt) || Date.now()
            ]
          );
        }
      }
    }

    res.json({ success: true, message: "Backup restored successfully" });
  } catch (err: any) {
    console.error("Restore Backup Error:", err);
    res.status(500).json({ error: "Failed to restore backup", details: err.message });
  }
});

app.get("/api/backup/snapshots", requireAuth, async (req: any, res) => {
  try {
    const list = listAvailableSnapshots();
    res.json({ snapshots: list });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to list snapshots", details: err.message });
  }
});



let appDictionary: Record<string, string> = {
    'facebook': 'Facebook',
    'google': 'Google',
    'github': 'GitHub',
    'youtube': 'YouTube',
    'twitter': 'Twitter',
    'instagram': 'Instagram',
    'reddit': 'Reddit',
    'discord': 'Discord',
    'twitch': 'Twitch',
    'spotify': 'Spotify',
    'netflix': 'Netflix',
    'amazon': 'Amazon',
    'linkedin': 'LinkedIn',
    'coinbase': 'Coinbase',
    'adguard': 'AdGuard Home', 'adgaurd': 'AdGuard Home', 'pihole': 'Pi-hole', 'pi-hole': 'Pi-hole',
    'proxmox': 'Proxmox', 'truenas': 'TrueNAS', 'portainer': 'Portainer', 'jellyfin': 'Jellyfin',
    'sonarr': 'Sonarr', 'radarr': 'Radarr', 'lidarr': 'Lidarr', 'readarr': 'Readarr', 
    'prowlarr': 'Prowlarr', 'pfsense': 'pfSense', 'opnsense': 'OPNsense', 
    'homeassistant': 'Home Assistant', 'home-assistant': 'Home Assistant',
    'nextcloud': 'Nextcloud', 'authelia': 'Authelia', 'authentik': 'Authentik',
    'nginx': 'Nginx Proxy Manager', 'npm': 'Nginx Proxy Manager',
    'grafana': 'Grafana', 'plex': 'Plex', 'unraid': 'Unraid', 'syncthing': 'Syncthing',
    'kibana': 'Kibana', 'prometheus': 'Prometheus', 'traefik': 'Traefik',
    'vaultwarden': 'Vaultwarden', 'bitwarden': 'Bitwarden', 'calibre': 'Calibre',
    'qbittorrent': 'qBittorrent', 'transmission': 'Transmission', 'deluge': 'Deluge',
    'nzbget': 'NZBGet', 'sabnzbd': 'SABnzbd', 'jackett': 'Jackett', 'ombi': 'Ombi',
    'overseerr': 'Overseerr', 'tautulli': 'Tautulli', 'uptime': 'Uptime Kuma',
    'kuma': 'Uptime Kuma', 'paperless': 'Paperless-ngx', 'photoprism': 'PhotoPrism',
    'immich': 'Immich', 'ghost': 'Ghost', 'wordpress': 'WordPress', 'gitea': 'Gitea',
    'gitlab': 'GitLab', 'jenkins': 'Jenkins', 'drone': 'Drone',
    'rancher': 'Rancher', 'freenas': 'FreeNAS', 'synology': 'Synology',
    'espn': 'ESPN', 'nba': 'NBA'
};

fetch('https://raw.githubusercontent.com/homarr-labs/dashboard-icons/main/tree.json')
  .then(res => res.json())
  .then(data => {
      if (data.png && Array.isArray(data.png)) {
          data.png.forEach((icon: string) => {
              let name = icon.replace('.png', '').replace('-dark', '').replace('-light', '');
              // STRICT: Exclude 1 and 2 letter icons to prevent false-positive dictionary matching
              if (name.length < 3) return;
              if (!appDictionary[name] && !appDictionary[name.replace(/-/g, '')]) {
                  let formatted = name.split('-').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
                  appDictionary[name] = formatted;
                  appDictionary[name.replace(/-/g, '')] = formatted;
              }
          });
          console.log(`Loaded online app dictionary: ${Object.keys(appDictionary).length} apps available.`);
      }
  })
  .catch(err => console.error("Failed to fetch online dictionary", err));

function decodeHTMLEntities(text: string) {
    const entities: Record<string, string> = {
        '&amp;': '&',
        '&lt;': '<',
        '&gt;': '>',
        '&quot;': '"',
        '&#39;': "'",
        '&apos;': "'",
        '&#x2F;': '/',
        '&#x60;': '`',
        '&#x3D;': '='
    };
    return text.replace(/&[#a-z0-9]+;/gi, (match) => {
        if (entities[match.toLowerCase()]) {
            return entities[match.toLowerCase()];
        }
        if (match.startsWith('&#x')) {
            return String.fromCharCode(parseInt(match.slice(3, -1), 16));
        }
        if (match.startsWith('&#')) {
            return String.fromCharCode(parseInt(match.slice(2, -1), 10));
        }
        return match;
    });
}

function getBetterTitle(title: string, urlString: string) {
    let finalTitle = decodeHTMLEntities((title || '').trim());
    
    // Clean common separator patterns like "Facebook – log in or sign up", "GitHub: Let's build from here"
    if (finalTitle) {
      const sepMatch = finalTitle.match(/^([A-Za-z0-9\s]{3,30}?)\s*[-–—:•·|/]\s*(log\s?in|sign\s?in|welcome|home|dashboard|the|let's|let’s|where|dive|watch|official|buy)/i);
      if (sepMatch && sepMatch[1]) {
        finalTitle = sepMatch[1].trim();
      } else {
        const noiseRegex = /^(sign\s?in|log\s?in|welcome(\s+to)?)\s*[-–—:•·|/]\s*|\s*[-–—:•·|/]\s*(sign\s?in|log\s?in|dashboard|home|welcome)$/gi;
        finalTitle = finalTitle.replace(noiseRegex, '').trim();
      }
    }

    const genericTitles = ['login', 'home', 'dashboard', 'welcome', 'index', 'sign in', 'log in', 'error', '404', 'forbidden', 'access denied', 'blocked', 'robot check', 'security check', 'just a moment', 'c', 'ibs'];
    const lowerTitle = finalTitle.toLowerCase();
    const isDomain = /^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(finalTitle);
    
    let hostname = '';
    try {
        hostname = new URL(urlString.startsWith('http') ? urlString : 'https://' + urlString).hostname.toLowerCase();
    } catch(e) { /* ignore */ }
    
    const brandPart = getDomainBrand(urlString || hostname);
    const domainPart = brandPart || (hostname.replace(/^www\./, '').split('.')[0] || '');
    const isTitleGeneric = !finalTitle || genericTitles.includes(lowerTitle) || finalTitle.includes('://') || isDomain || finalTitle.length < 3;

    // Check dictionary matching on exact hostname segments ONLY (never arbitrary substring includes!)
    if (hostname) {
        const hostParts = hostname.replace(/^www\./, '').split(/[\.:]/).filter(p => p.length >= 3 && !['com', 'org', 'net', 'io', 'app', 'local', 'lan', 'home', 'internal'].includes(p));
        
        let dictMatch: string | null = null;
        for (const part of hostParts) {
            if (appDictionary[part]) {
                dictMatch = appDictionary[part];
                break;
            }
            const clean = part.replace(/-/g, '');
            if (appDictionary[clean]) {
                dictMatch = appDictionary[clean];
                break;
            }
        }

        // If title was generic or empty, use the dictionary match or clean brand name
        if (isTitleGeneric) {
            if (dictMatch) {
                finalTitle = dictMatch;
            } else if (brandPart) {
                finalTitle = brandPart.charAt(0).toUpperCase() + brandPart.slice(1);
            } else if (domainPart) {
                finalTitle = domainPart.charAt(0).toUpperCase() + domainPart.slice(1);
            }
        }
    }
    
    const resolvedBrand = brandPart || domainPart;
    return finalTitle || (resolvedBrand ? resolvedBrand.charAt(0).toUpperCase() + resolvedBrand.slice(1) : '');
}

function extractIconsFromHtml(html: string, baseUrl: URL, query = ''): string[] {
  const icons = new Set<string>();

  // 1. Extract link tags: apple-touch-icon, icon, mask-icon, manifest
  const linkRegex = /<link[^>]+rel=["']?(?:shortcut icon|icon|apple-touch-icon|mask-icon)["']?[^>]*href=["']([^"'>\s]+)["']/gi;
  let match;
  while ((match = linkRegex.exec(html)) !== null) {
    if (match[1] && !match[1].includes('&#')) icons.add(match[1]);
  }
  
  // 2. OpenGraph / Twitter Image (non-greedy within a single meta tag)
  const ogImageRegex1 = /<meta\s+[^>]*?(?:property|name)=["'](?:og:image|twitter:image|twitter:image:src)["'][^>]*?content=["']([^"'>\s]+)["'][^>]*>/gi;
  const ogImageRegex2 = /<meta\s+[^>]*?content=["']([^"'>\s]+)["'][^>]*?(?:property|name)=["'](?:og:image|twitter:image|twitter:image:src)["'][^>]*>/gi;
  while ((match = ogImageRegex1.exec(html)) !== null) {
    if (match[1] && !match[1].includes('&#')) icons.add(match[1]);
  }
  while ((match = ogImageRegex2.exec(html)) !== null) {
    if (match[1] && !match[1].includes('&#')) icons.add(match[1]);
  }

  // 3. Search site's HTML strictly for logo/brand images (never unanchored query substrings like "ple" inside "apple")
  const escapedQuery = query && query.trim().length >= 3
    ? query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    : '';
  const wordQueryRegex = escapedQuery ? new RegExp(`\\b${escapedQuery}\\b`, 'i') : null;

  const imgRegex = /<img\s+[^>]*?src=["']([^"'>\s]+)["'][^>]*>/gi;
  while ((match = imgRegex.exec(html)) !== null) {
    const fullTag = match[0];
    const src = match[1];
    if (!src || src.startsWith('data:') || src.includes('&#')) continue;
    const isLogoOrBrand = /logo|brand|site-icon|header-img|navbar-brand|custom-logo/i.test(fullTag);
    const isPromoOrProduct = /product|banner|carousel|slider|hero|promo|thumb|gallery|avatar/i.test(fullTag);
    if (isLogoOrBrand && !isPromoOrProduct) {
      icons.add(src);
    } else if (wordQueryRegex && wordQueryRegex.test(fullTag) && /header|nav|logo|icon/i.test(fullTag) && !isPromoOrProduct) {
      icons.add(src);
    }
  }

  // 4. Also check source tags inside picture elements for site logos
  const sourceRegex = /<source\s+[^>]*?srcset=["']([^"'>]+)["'][^>]*>/gi;
  while ((match = sourceRegex.exec(html)) !== null) {
    const rawSrc = match[1].split(',')[0].trim().split(' ')[0];
    if (rawSrc && !rawSrc.includes('&#') && /logo|brand|site-icon|navbar-brand/i.test(match[0]) && !/product|banner|carousel|slider|hero/i.test(match[0])) {
      icons.add(rawSrc);
    }
  }

  // Resolve relative paths to absolute URLs (decoding &amp;) with strict validation
  const resolved = Array.from(icons).map(rawIcon => {
    try {
      if (!rawIcon || typeof rawIcon !== 'string' || rawIcon.length > 500) return null;
      const icon = rawIcon.replace(/&amp;/gi, '&').trim();
      if (icon.includes(' ') || icon.includes('&#') || icon.includes('<') || icon.includes('>')) return null;
      const u = new URL(icon, baseUrl);
      if (!['http:', 'https:'].includes(u.protocol)) return null;
      return u.href;
    } catch {
      return null;
    }
  }).filter((icon): icon is string => {
    if (!icon) return false;
    const l = icon.toLowerCase();
    if (l.endsWith('.ico') || l.includes('.ico?') || l.includes('favicon.ico')) return false;
    if (l.includes('feed-icon') || l.includes('rss-icon') || l.includes('14x14') || l.includes('spacer') || l.includes('pixel')) return false;
    return true;
  });

  // Drop tiny 16px/32px query-resized variants when a larger version of the exact same origin+pathname exists
  const basePathsWithHiRes = new Set<string>();
  for (const urlStr of resolved) {
    if (!/[?&](?:w|width|s|size)=(?:16|24|32)\b/i.test(urlStr)) {
      try {
        const u = new URL(urlStr);
        basePathsWithHiRes.add(`${u.origin}${u.pathname}`);
      } catch {}
    }
  }

  return [...new Set(resolved)].filter(urlStr => {
    if (/[?&](?:w|width|s|size)=(?:16|24|32)\b/i.test(urlStr)) {
      try {
        const u = new URL(urlStr);
        if (basePathsWithHiRes.has(`${u.origin}${u.pathname}`)) return false;
      } catch {}
    }
    return true;
  });
}

function isBlockedOutboundHost(hostname: string): boolean {
  const h = (hostname || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (
    h === "localhost" ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h === "metadata.google.internal" ||
    h.endsWith(".internal") ||
    h.endsWith(".local")
  ) {
    return true;
  }
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) {
    return true;
  }
  if (/^(fc|fd|fe80):/i.test(h)) {
    return true;
  }
  return false;
}

app.post("/api/scrape-metadata", requireAuth, async (req: any, res) => {
  const { url, query } = req.body;
  if (!url || typeof url !== "string") return res.status(400).json({ error: "URL is required" });

  let targetUrl = url.trim();
  if (!targetUrl.startsWith('http')) targetUrl = 'https://' + targetUrl;

  const actualDomain = getActualDomain(targetUrl);
  const actualBrand = getDomainBrand(targetUrl);

  let pageTitle = '';
  const hdIcons: string[] = [];
  let baseUrl: URL;
  try {
    baseUrl = new URL(targetUrl);
    if (!["http:", "https:"].includes(baseUrl.protocol)) {
      return res.status(400).json({ error: "Invalid URL protocol" });
    }
  } catch {
    return res.status(400).json({ error: "Invalid URL" });
  }

  const fetchAndScrape = async (fetchUrl: string) => {
    try {
      const parsedTarget = new URL(fetchUrl);
      if (!["http:", "https:"].includes(parsedTarget.protocol) || isBlockedOutboundHost(parsedTarget.hostname)) {
        return null;
      }
      const response = await fetch(parsedTarget.href, {
        redirect: 'follow',
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' },
        signal: AbortSignal.timeout(4500)
      });
      if (!response.ok) return null;
      const currentUrl = new URL(response.url);
      if (isBlockedOutboundHost(currentUrl.hostname)) return null;
      const html = await response.text();

      let title = '';
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      if (titleMatch) title = titleMatch[1].trim();
      if (!title) {
        const ogTitleMatch = html.match(/<meta[^>]*property=["']?og:title["']?[^>]*content=["']([^"']+)["']/i);
        if (ogTitleMatch) title = ogTitleMatch[1].trim();
      }

      const scraped = extractIconsFromHtml(html, currentUrl, query);
      return { title, icons: scraped, url: currentUrl };
    } catch {
      return null;
    }
  };

  // 1. Try fetching target URL (skipped automatically if LAN/private IP, while still resolving local catalog icons below)
  const targetResult = await fetchAndScrape(targetUrl);
  if (targetResult) {
    if (targetResult.title) pageTitle = targetResult.title;
    hdIcons.push(...targetResult.icons);
    baseUrl = targetResult.url;
  }

  // 2. Fetch actual root domain if target URL was a subdomain (like ibs.bankwest.com.au -> bankwest.com.au)
  // or if target URL returned 0 logos or failed
  if (actualDomain) {
    const isSubdomain = baseUrl.hostname.toLowerCase() !== actualDomain.toLowerCase() && baseUrl.hostname.toLowerCase() !== `www.${actualDomain.toLowerCase()}`;
    const needsDomainLogos = isSubdomain || hdIcons.length === 0;

    if (needsDomainLogos) {
      // Scrape actual domain (try www first, then apex)
      const domainResults = await Promise.allSettled([
        fetchAndScrape(`https://www.${actualDomain}/`),
        fetchAndScrape(`https://${actualDomain}/`)
      ]);
      for (const r of domainResults) {
        if (r.status === 'fulfilled' && r.value) {
          if (!pageTitle && r.value.title) pageTitle = r.value.title;
          hdIcons.push(...r.value.icons);
        }
      }
    }

    // Google 128px high-res favicon for actual domain and www.actualDomain
    const gUrls = [
      `https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${actualDomain}&size=128`,
      `https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://www.${actualDomain}&size=128`
    ];
    if (baseUrl.origin && !baseUrl.origin.includes(actualDomain)) {
      gUrls.push(`https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${baseUrl.origin}&size=128`);
    }

    await Promise.allSettled(gUrls.map(async gUrl => {
      try {
        const gRes = await fetch(gUrl, { signal: AbortSignal.timeout(1500) });
        if (gRes.ok) {
          hdIcons.push(gUrl);
        }
      } catch {}
    }));

    // Common logo paths on the actual domain (public hosts only)
    const probeDomains = [actualDomain, `www.${actualDomain}`].filter(d => !isBlockedOutboundHost(d));
    if (isSubdomain && baseUrl.hostname && !isBlockedOutboundHost(baseUrl.hostname)) {
      probeDomains.push(baseUrl.hostname);
    }

    const commonPaths = [
      '/logo.svg', '/logo.png', '/assets/logo.svg', '/assets/logo.png',
      '/images/logo.svg', '/images/logo.png', '/static/logo.svg', '/static/logo.png',
      '/favicon.png', '/apple-touch-icon.png'
    ];
    if (actualBrand) {
      commonPaths.push(`/${actualBrand}.svg`, `/${actualBrand}.png`);
    }

    await Promise.allSettled(probeDomains.flatMap(d => 
      commonPaths.map(async p => {
        try {
          const full = `https://${d}${p}`;
          const res = await fetch(full, { method: 'HEAD', signal: AbortSignal.timeout(1500) });
          if (res.ok) {
            const type = res.headers.get('content-type') || '';
            if (type.includes('image') || type.includes('svg')) {
              hdIcons.unshift(full);
            }
          }
        } catch {}
      })
    ));
  }

  // 3. Exact-only candidate slugs for repository lookup (never fuzzy prefix, never split title words)
  const finalTitle = getBetterTitle(pageTitle || '', baseUrl.href);
  const cleanBrand = (finalTitle || '').split(/[-|–|—|:•·]/)[0].trim();
  const cleanBrandWords = cleanBrand.split(/\s+/).filter(Boolean);
  const genericTitleBrands = new Set([
    'home', 'welcome', 'login', 'sign', 'signin', 'dashboard', 'portal',
    'official', 'website', 'index', 'error', 'loading', 'justamoment'
  ]);
  const cleanBrandSlug =
    cleanBrandWords.length >= 1 && cleanBrandWords.length <= 2
      ? cleanBrand.toLowerCase().replace(/[^a-z0-9]/g, '')
      : '';
  const safeCleanBrandSlug = genericTitleBrands.has(cleanBrandSlug) ? '' : cleanBrandSlug;

  const brandSlug = actualBrand ? actualBrand.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  const subAppSlug = getSubdomainAppSlug(baseUrl.href).toLowerCase().replace(/[^a-z0-9]/g, '');
  const isLocalHost = isLocalOrSelfHostedHost(targetUrl);
  const isRegionalDomain = isRegionalCountryDomain(targetUrl);
  const searchSlug = query ? query.trim().toLowerCase().replace(/[^a-z0-9]/g, '') : '';

  const isXOrTwitter =
    actualDomain === 'x.com' ||
    actualDomain === 'twitter.com' ||
    baseUrl.hostname === 'x.com' ||
    baseUrl.hostname === 'www.x.com' ||
    baseUrl.hostname === 'twitter.com' ||
    baseUrl.hostname === 'www.twitter.com';

  // Only include searchSlug / safeCleanBrandSlug on regional domains if they match the domain brand or on local/self-hosted hosts
  const candidateSlugs = [...new Set([
    ...(isXOrTwitter ? ['x', 'twitter'] : []),
    subAppSlug,
    brandSlug,
    ...(!isRegionalDomain || isLocalHost ? [safeCleanBrandSlug] : []),
    ...(isLocalHost ? [searchSlug] : [])
  ].filter(s => s && (s.length >= 2 || (s === 'x' && (dashIconsSet.has('x') || simpleIconsSet.has('x'))))))];

  const repoIcons: string[] = [];
  for (const slug of candidateSlugs) {
    if (homarrIconsSet.has(slug)) {
      repoIcons.push(`https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/${slug}.svg`);
      repoIcons.push(`https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/${slug}.png`);
    }
    if (selfhstIconsSet.has(slug)) {
      repoIcons.push(`https://cdn.jsdelivr.net/gh/selfhst/icons/svg/${slug}.svg`);
      repoIcons.push(`https://cdn.jsdelivr.net/gh/selfhst/icons/png/${slug}.png`);
    }
    const validWalkx = await getVerifiedWalkxcode(slug);
    if (validWalkx.length > 0) {
      repoIcons.push(...validWalkx);
    }
    if (simpleIconsSet.has(slug)) {
      repoIcons.push(`https://cdn.simpleicons.org/${slug}`);
      repoIcons.push(`https://cdn.simpleicons.org/${slug}/white`);
      repoIcons.push(`https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/${slug}.svg`);
    }
    if (dashIconsSet.has(slug)) {
      repoIcons.push(`https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/svg/${slug}.svg`);
      repoIcons.push(`https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/${slug}.png`);
    }
  }

  // 4. Verify domain icon services (Unavatar, Google 128px Favicon V2, icon.horse) for actual domain
  if (actualDomain) {
    const unavatarUrl = `https://unavatar.io/${actualDomain}?fallback=false`;
    try {
      const uRes = await fetch(unavatarUrl, { method: 'GET', signal: AbortSignal.timeout(1500) });
      const cType = uRes.headers.get('content-type') || '';
      if (uRes.ok && cType.startsWith('image/')) {
        hdIcons.push(unavatarUrl);
      }
    } catch {}

    hdIcons.push(`https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${actualDomain}&size=128`);
    hdIcons.push(`https://icon.horse/icon/${actualDomain}`);
  }

  // 5. Query Wikipedia / Wikimedia Commons ONLY when non-regional and no verified repo or site logos were found yet
  if (!isRegionalDomain && repoIcons.length === 0 && hdIcons.length <= 2) {
    const wikiQueries = [cleanBrand, actualBrand].filter(
      w => w && w.trim().length >= 4 && !genericTitleBrands.has(w.toLowerCase().replace(/[^a-z0-9]/g, ''))
    );
    for (const wq of [...new Set(wikiQueries)].slice(0, 2)) {
      const wikiLogos = await getWikimediaLogos(wq);
      if (wikiLogos.length > 0) {
        hdIcons.push(...wikiLogos);
      }
    }
  }

  // For regional country-code domains (e.g. .com.au, .co.uk, .co.nz), authentic site/domain icons ALWAYS lead;
  // for global/self-hosted apps, exact-matched verified catalog icons lead.
  const orderedCandidates = isRegionalDomain
    ? [...hdIcons, ...repoIcons]
    : [...repoIcons, ...hdIcons];

  const isMonochrome = (url: string) => {
    const lower = url.toLowerCase();
    return lower.includes('jsdelivr.net/npm/simple-icons') || 
           lower.includes('/simple-icons@') || 
           lower.includes('/simple-icons/') ||
           lower.includes('/white') || 
           lower.includes('/000000') ||
           lower.includes('/black');
  };

  const rawIcons = [...new Set(orderedCandidates)].filter(ico => 
    ico && 
    ico !== '/default-globe.svg' &&
    !ico.includes('default-globe.svg') &&
    !ico.toLowerCase().endsWith('.ico') && 
    !ico.toLowerCase().includes('.ico?') && 
    !ico.toLowerCase().includes('favicon.ico')
  );

  // Partition: ALL HQ coloured and original logos first, custom monochrome (black & white) variants at the end
  const colouredIcons = rawIcons.filter(ico => !isMonochrome(ico));
  const customMonoIcons = rawIcons.filter(ico => isMonochrome(ico));

  const finalIcons = [...colouredIcons, ...customMonoIcons];

  return res.json({
    title: finalTitle,
    icons: finalIcons,
    siteUrl: baseUrl.href
  });
});

// Real-time verified icon catalog search endpoint
app.get("/api/search-icons", requireAuth, (req: any, res) => {
  const query = (req.query.q || "").toString();
  const exactOnly = req.query.exact === '1' || req.query.exact === 'true';
  const icons = searchVerifiedIcons(query, 50, exactOnly);
  res.json({ icons });
});


// Real-time web search via DuckDuckGo HTML
app.get("/api/search", requireAuth, async (req: any, res) => {
  const query = req.query.q;
  if (!query) return res.json({ results: [] });
  try {
    const response = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36' }
    });
    const html = await response.text();
    const results = [];
    const regex = /<a rel="nofollow" class="result__a" href="([^"]+)">([\s\S]*?)<\/a>/gi;
    let match;
    while ((match = regex.exec(html)) !== null) {
      let url = match[1];
      if (url.startsWith('//duckduckgo.com/l/?uddg=')) {
          url = decodeURIComponent(url.split('uddg=')[1].split('&')[0]);
      }
      let title = match[2].replace(/<\/?[^>]+(>|$)/g, "").trim();
      if (title && url) {
         results.push({ title, url });
      }
    }
    res.json({ results: results.slice(0, 5) }); // return top 5
  } catch (err) {
    res.json({ results: [] });
  }
});

// Backgrounds
app.get("/api/backgrounds", requireAuth, async (req: any, res) => {
  const db = await getDb();
  const bgs = await db.all("SELECT * FROM backgrounds WHERE user_id = ?", [req.userId]);
  res.json(bgs);
});

app.post("/api/backgrounds", requireAuth, upload.single("file"), async (req: any, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });

  const isVideo = req.file.mimetype.startsWith("video/");
  const newBg = {
    id: req.file.filename,
    userId: req.userId,
    url: `/uploads/${req.file.filename}`,
    type: isVideo ? "video" : "image",
    originalName: req.file.originalname,
    createdAt: Date.now(),
  };

  const db = await getDb();
  await db.run(
    "INSERT INTO backgrounds (id, user_id, url, type, original_name, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [newBg.id, newBg.userId, newBg.url, newBg.type, newBg.originalName, newBg.createdAt]
  );
  
  res.json(newBg);
});

app.delete("/api/backgrounds/:id", requireAuth, async (req: any, res) => {
  const rawId = typeof req.params.id === "string" ? req.params.id : "";
  const safeId = path.basename(rawId);
  if (!safeId || safeId !== rawId) {
    return res.status(400).json({ error: "Invalid background ID" });
  }
  const db = await getDb();
  const bg = await db.get("SELECT * FROM backgrounds WHERE id = ? AND user_id = ?", [safeId, req.userId]);

  if (bg) {
    const uploadsBase = path.resolve(UPLOADS_DIR);
    const resolvedFile = path.resolve(UPLOADS_DIR, path.basename(String(bg.id)));
    if (resolvedFile.startsWith(uploadsBase + path.sep) && fs.existsSync(resolvedFile)) {
      fs.unlinkSync(resolvedFile);
    }
    await db.run("DELETE FROM backgrounds WHERE id = ? AND user_id = ?", [safeId, req.userId]);
    res.json({ success: true });
  } else {
    res.status(404).json({ error: "Not found" });
  }
});

// SSH Profiles API
app.get("/api/ssh/profiles", requireAuth, async (req: any, res) => {
  try {
    const db = await getDb();
    const rows = await db.all("SELECT id, name, host, port, username, auth_type as authType, private_key as privateKey, passphrase, created_at as createdAt FROM ssh_profiles WHERE user_id = ? ORDER BY created_at DESC", [req.userId]);
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/ssh/profiles", requireAuth, async (req: any, res) => {
  try {
    const { name, host, port = 22, username, authType = 'password', privateKey = '', passphrase = '' } = req.body;
    if (!name || !host || !username) {
      return res.status(400).json({ error: "Name, Host, and Username are required." });
    }
    const id = uuidv4();
    const db = await getDb();
    const createdAt = Date.now();
    await db.run(
      "INSERT INTO ssh_profiles (id, user_id, name, host, port, username, auth_type, private_key, passphrase, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [id, req.userId, name, host, Number(port) || 22, username, authType, privateKey, passphrase, createdAt]
    );
    res.json({ id, name, host, port: Number(port) || 22, username, authType, privateKey, passphrase, createdAt });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.put("/api/ssh/profiles/:id", requireAuth, async (req: any, res) => {
  try {
    const { id } = req.params;
    const { name, host, port = 22, username, authType = 'password', privateKey = '', passphrase = '' } = req.body;
    const db = await getDb();
    await db.run(
      "UPDATE ssh_profiles SET name = ?, host = ?, port = ?, username = ?, auth_type = ?, private_key = ?, passphrase = ? WHERE id = ? AND user_id = ?",
      [name, host, Number(port) || 22, username, authType, privateKey, passphrase, id, req.userId]
    );
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/ssh/profiles/:id", requireAuth, async (req: any, res) => {
  try {
    const { id } = req.params;
    const db = await getDb();
    await db.run("DELETE FROM ssh_profiles WHERE id = ? AND user_id = ?", [id, req.userId]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// SSH Terminal WebSocket Server
const httpServer = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

wss.on("connection", (ws: WebSocket, req: any) => {
  let sshClient: SshClient | null = null;
  let sshStream: any = null;
  let authenticatedUserId: number | null = req.userId || null;

  const send = (obj: any) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(obj));
    }
  };

  // Heartbeat ping loop to prevent reverse proxy (Nginx Proxy Manager / Cloudflare) 60s idle timeout
  const heartbeatTimer = setInterval(() => {
    if (ws.readyState === WebSocket.OPEN) {
      send({ type: "heartbeat", time: Date.now() });
    } else {
      clearInterval(heartbeatTimer);
    }
  }, 15000);

  ws.on("message", async (msgStr: string) => {
    try {
      const msg = JSON.parse(msgStr.toString());
      if (msg.action === "ping") {
        send({ type: "pong", time: Date.now() });
        return;
      }

      if (!authenticatedUserId && typeof msg.authToken === "string" && msg.authToken.trim()) {
        try {
          const decoded = jwt.verify(msg.authToken.trim(), JWT_SECRET) as any;
          if (decoded && decoded.userId) {
            const db = await getDb();
            const existing = await db.get("SELECT id FROM users WHERE id = ?", [decoded.userId]);
            if (existing) authenticatedUserId = existing.id;
          }
        } catch {}
      }

      if (!authenticatedUserId) {
        send({ type: "error", message: "Unauthorized session. Please sign in again." });
        ws.close();
        return;
      }

      if (msg.action === "connect") {
        const { host, port = 22, username, password, privateKey, passphrase, term = "xterm-256color", cols = 80, rows = 24 } = msg;

        if (!host || !username) {
          send({ type: "error", message: "Host and Username are required to connect." });
          return;
        }

        if (sshClient) {
          try { sshClient.end(); } catch (e) {}
          sshClient = null;
          sshStream = null;
        }

        send({ type: "status", status: "connecting", message: `Connecting to ${username}@${host}:${port}...` });

        sshClient = new SshClient();

        sshClient.on("ready", () => {
          send({ type: "status", status: "connected", message: `Connected to ${username}@${host}:${port}` });
          
          sshClient!.shell({ term, cols: Number(cols) || 80, rows: Number(rows) || 24 }, (err, stream) => {
            if (err) {
              send({ type: "error", message: "Shell initialization failed: " + err.message });
              return;
            }

            sshStream = stream;

            stream.on("data", (chunk: Buffer) => {
              send({ type: "data", data: chunk.toString("utf-8") });
            });

            stream.stderr.on("data", (chunk: Buffer) => {
              send({ type: "data", data: chunk.toString("utf-8") });
            });

            stream.on("close", () => {
              send({ type: "status", status: "closed", message: "\r\n[Session closed by remote host]\r\n" });
              try { sshClient?.end(); } catch (e) {}
              sshClient = null;
              sshStream = null;
            });
          });
        });

        sshClient.on("error", (err: any) => {
          send({ type: "error", message: "SSH Error: " + (err.message || err.toString()) });
        });

        sshClient.on("close", () => {
          send({ type: "status", status: "closed", message: "\r\n[Connection closed]\r\n" });
        });

        const connectConfig: any = {
          host,
          port: Number(port) || 22,
          username,
          readyTimeout: 30000,
          keepaliveInterval: 10000,
          // Allow up to 60 missed keepalives (10 mins) during heavy CPU/disk I/O operations (like apt install docker-ce / update-initramfs)
          keepaliveCountMax: 60
        };

        if (privateKey && String(privateKey).trim()) {
          connectConfig.privateKey = String(privateKey).trim();
          if (passphrase) connectConfig.passphrase = passphrase;
        } else if (password) {
          connectConfig.password = password;
        }

        try {
          sshClient.connect(connectConfig);
        } catch (err: any) {
          send({ type: "error", message: "Connection initiation error: " + err.message });
        }

      } else if (msg.action === "data") {
        if (sshStream) {
          sshStream.write(msg.data);
        }
      } else if (msg.action === "resize") {
        if (sshStream) {
          sshStream.setWindow(Number(msg.rows) || 24, Number(msg.cols) || 80, 0, 0);
        }
      } else if (msg.action === "disconnect") {
        if (sshClient) {
          try { sshClient.end(); } catch (e) {}
          sshClient = null;
          sshStream = null;
        }
        send({ type: "status", status: "disconnected", message: "\r\n[Disconnected by user]\r\n" });
      }
    } catch (err: any) {
      console.error("WS error:", err);
    }
  });

  ws.on("close", () => {
    clearInterval(heartbeatTimer);
    if (sshClient) {
      try { sshClient.end(); } catch (e) {}
      sshClient = null;
      sshStream = null;
    }
  });
});

function extractCookieValue(cookieHeader: string | undefined, name: string): string {
  if (!cookieHeader) return "";
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) {
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        return rest.join("=");
      }
    }
  }
  return "";
}

httpServer.on("upgrade", async (request, socket, head) => {
  try {
    const url = new URL(request.url || "", `http://${request.headers.host}`);
    if (url.pathname === "/api/terminal/ws") {
      const cookieToken = extractCookieValue(request.headers.cookie, "token");
      if (cookieToken) {
        try {
          const decoded = jwt.verify(cookieToken, JWT_SECRET) as any;
          if (decoded && decoded.userId) {
            const db = await getDb();
            const existing = await db.get("SELECT id FROM users WHERE id = ?", [decoded.userId]);
            if (existing) {
              (request as any).userId = existing.id;
            }
          }
        } catch {}
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    }
  } catch (e) {
    socket.destroy();
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    // Serve hashed assets immutably with 1-year cache
    app.use("/assets", express.static(path.join(distPath, "assets"), {
      maxAge: '1y',
      immutable: true,
      etag: true,
    }));
    // Serve other static files
    app.use(express.static(distPath, {
      maxAge: '1h',
      etag: true,
    }));
    app.get("*", (req, res) => {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
