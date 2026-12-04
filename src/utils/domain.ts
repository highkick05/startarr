// Multi-part ccTLDs to correctly extract apex/root domain and brand
const TWO_PART_TLDS = new Set([
  'com.au', 'net.au', 'org.au', 'edu.au', 'gov.au', 'asn.au', 'id.au',
  'co.uk', 'org.uk', 'me.uk', 'net.uk', 'ac.uk', 'gov.uk', 'ltd.uk', 'plc.uk',
  'co.nz', 'net.nz', 'org.nz', 'govt.nz', 'ac.nz',
  'co.za', 'org.za', 'net.za', 'gov.za',
  'co.jp', 'ne.jp', 'or.jp', 'go.jp', 'ac.jp',
  'com.br', 'net.br', 'org.br', 'gov.br',
  'com.sg', 'edu.sg', 'gov.sg', 'net.sg', 'org.sg',
  'co.in', 'net.in', 'org.in', 'gen.in', 'firm.in', 'ind.in', 'nic.in', 'gov.in',
  'com.mx', 'org.mx', 'gob.mx', 'edu.mx', 'net.mx',
  'co.kr', 'ne.kr', 'or.kr', 're.kr', 'pe.kr', 'go.kr',
  'com.tw', 'org.tw', 'idv.tw', 'gov.tw', 'edu.tw',
  'co.id', 'web.id', 'or.id', 'go.id',
  'com.tr', 'org.tr', 'net.tr', 'gov.tr', 'edu.tr',
  'com.ar', 'org.ar', 'gob.ar',
  'com.hk', 'org.hk', 'edu.hk', 'gov.hk',
  'com.my', 'org.my', 'gov.my', 'edu.my',
  'com.ph', 'org.ph', 'gov.ph', 'edu.ph',
  'co.th', 'or.th', 'go.th', 'ac.th'
]);

/**
 * Extracts the actual domain (root/apex domain) from any URL or hostname.
 * Example: 'ibs.bankwest.com.au' -> 'bankwest.com.au'
 * Example: 'https://ibs.bankwest.com.au/BWLogin/rib.aspx' -> 'bankwest.com.au'
 * Example: 'www.bankwest.com.au' -> 'bankwest.com.au'
 * Example: 'subdomain.example.com' -> 'example.com'
 */
export function getActualDomain(urlOrHostname: string): string {
  if (!urlOrHostname) return '';
  try {
    let host = urlOrHostname.trim();
    if (host.includes('://')) {
      host = new URL(host).hostname;
    } else {
      host = host.split('/')[0].split('?')[0].split('#')[0];
    }
    host = host.toLowerCase().replace(/:\d+$/, '');
    host = host.replace(/^\.+|\.+$/g, '');

    const parts = host.split('.');
    if (parts.length <= 2) {
      return host;
    }

    const lastTwo = parts.slice(-2).join('.');
    if (TWO_PART_TLDS.has(lastTwo)) {
      if (parts.length >= 3) {
        return parts.slice(-3).join('.');
      }
      return host;
    }

    return parts.slice(-2).join('.');
  } catch {
    return urlOrHostname;
  }
}

/**
 * Extracts the brand name / primary slug from a domain or URL.
 * Example: 'ibs.bankwest.com.au' -> 'bankwest'
 * Example: 'www.bankwest.com.au' -> 'bankwest'
 * Example: 'app.slack.com' -> 'slack'
 */
export function getDomainBrand(urlOrHostname: string): string {
  const actualDomain = getActualDomain(urlOrHostname);
  if (!actualDomain) return '';
  const parts = actualDomain.split('.');
  if (parts.length >= 3) {
    const lastTwo = parts.slice(-2).join('.');
    if (TWO_PART_TLDS.has(lastTwo)) {
      return parts[parts.length - 3] || parts[0];
    }
  }
  return parts[0] || '';
}

export const GENERIC_SUBDOMAINS = new Set([
  'www', 'dev', 'stage', 'staging', 'test', 'testing', 'uat', 'qa', 'prod', 'production',
  'beta', 'alpha', 'demo', 'sandbox', 'preview', 'app', 'apps', 'portal', 'my', 'ibs',
  'care', 'auth', 'login', 'sso', 'id', 'account', 'accounts', 'api', 'admin', 'adm',
  'web', 'shop', 'store', 'secure', 'online', 'cloud', 'mail', 'webmail', 'docs',
  'help', 'support', 'status', 'cdn', 'static', 'assets', 'media', 'img', 'images',
  'm', 'mobile', 'dashboard', 'console', 'manage', 'panel', 'client', 'clients', 'vpn', 'remote'
]);

const REGIONAL_COUNTRY_TLDS = new Set([
  'au', 'uk', 'nz', 'za', 'jp', 'br', 'sg', 'in', 'mx', 'kr', 'tw', 'id',
  'tr', 'ar', 'hk', 'my', 'ph', 'th', 'ca', 'de', 'fr', 'nl', 'es', 'se',
  'no', 'dk', 'fi', 'pl', 'ch', 'at', 'be', 'ie', 'pt', 'cz', 'gr', 'hu',
  'ro', 'il', 'ae', 'cl', 'pe', 'vn'
]);

/**
 * Extracts a meaningful app slug from a subdomain (e.g. 'sonarr.mydomain.com' -> 'sonarr'),
 * ignoring generic environment or portal subdomains like 'www', 'dev', 'stage', 'ibs', 'app'.
 */
export function getSubdomainAppSlug(urlOrHostname: string): string {
  if (!urlOrHostname) return '';
  try {
    let host = urlOrHostname.trim();
    if (host.includes('://')) {
      host = new URL(host).hostname;
    } else {
      host = host.split('/')[0].split('?')[0].split('#')[0];
    }
    host = host.toLowerCase().replace(/:\d+$/, '').replace(/^\.+|\.+$/g, '');
    const actualDomain = getActualDomain(host);
    if (!actualDomain || host === actualDomain || host === `www.${actualDomain}`) {
      return '';
    }
    if (!host.endsWith(`.${actualDomain}`)) return '';
    const subPart = host.slice(0, -(actualDomain.length + 1));
    const firstLabel = subPart.split('.')[0] || '';
    if (!firstLabel || GENERIC_SUBDOMAINS.has(firstLabel)) {
      return '';
    }
    return firstLabel;
  } catch {
    return '';
  }
}

/**
 * Returns true if the URL/hostname belongs to a regional country-code TLD (e.g. .com.au, .co.uk, .co.nz, .ca, .de),
 * excluding global tech ccTLDs (.io, .ai, .tv, .me, .co, .gg, .sh, .to, .fm, .ly, .is).
 */
export function isRegionalCountryDomain(urlOrHostname: string): boolean {
  const actualDomain = getActualDomain(urlOrHostname);
  if (!actualDomain || !actualDomain.includes('.')) return false;
  const parts = actualDomain.split('.');
  if (parts.length >= 2) {
    const lastTwo = parts.slice(-2).join('.');
    if (TWO_PART_TLDS.has(lastTwo)) return true;
  }
  const tld = parts[parts.length - 1];
  return REGIONAL_COUNTRY_TLDS.has(tld);
}

/**
 * Returns true if the URL points to localhost, an IP address, a LAN hostname (.local, .lan, .internal),
 * or uses a custom self-hosted port (not 80/443).
 */
export function isLocalOrSelfHostedHost(urlOrHostname: string): boolean {
  if (!urlOrHostname) return false;
  try {
    const withProto = urlOrHostname.includes('://') ? urlOrHostname : `http://${urlOrHostname}`;
    const parsed = new URL(withProto);
    const host = parsed.hostname.toLowerCase();
    const port = parsed.port;
    if (port && port !== '80' && port !== '443') return true;
    if (host === 'localhost' || !host.includes('.')) return true;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) return true;
    if (/\.(local|lan|internal|home|arpa|homelab|localdomain|ts\.net)$/i.test(host)) return true;
    return false;
  } catch {
    return false;
  }
}

