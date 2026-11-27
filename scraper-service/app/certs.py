"""CA bundle for outgoing HTTPS.

Python's HTTP clients trust only certifi's bundle by default, not the operating system's certificate
store. On networks that inspect HTTPS (common on company laptops), the proxy's root certificate lives
only in the OS store, so every request fails with CERTIFICATE_VERIFY_FAILED. This builds a bundle of
certifi + the OS store, so verification stays ON and still works behind such a proxy.
"""

import os
import ssl
import sys
from pathlib import Path

import certifi

SERVER_AUTH_OID = "1.3.6.1.5.5.7.3.1"
CACHE_DIR = Path(__file__).resolve().parent.parent / ".cache"


def _os_store_pems() -> list[str]:
    if sys.platform == "win32":
        pems = []
        for store in ("ROOT", "CA"):
            for der, encoding, trust in ssl.enum_certificates(store):
                # trust is True (any purpose) or a set of allowed purposes; keep server-auth ones.
                if encoding == "x509_asn" and (trust is True or SERVER_AUTH_OID in trust):
                    pems.append(ssl.DER_cert_to_PEM_cert(der))
        return pems
    cafile = ssl.get_default_verify_paths().cafile
    if cafile and os.path.isfile(cafile):
        return [Path(cafile).read_text(encoding="utf-8", errors="ignore")]
    return []


def ca_bundle_path() -> str | None:
    """Path to the CA bundle to verify against, or None for certifi's default."""
    custom = os.getenv("SCRAPER_CA_CERT", "").strip()
    if custom:
        if not Path(custom).is_file():
            raise RuntimeError(f"SCRAPER_CA_CERT points to a missing file: {custom}")
        return custom
    if os.getenv("SCRAPER_SYSTEM_CA", "true").strip().lower() in ("0", "false", "no", "off"):
        return None
    extra = _os_store_pems()
    if not extra:
        return None
    CACHE_DIR.mkdir(exist_ok=True)
    bundle = CACHE_DIR / "ca-bundle.pem"
    bundle.write_text(certifi.contents() + "\n" + "\n".join(extra), encoding="utf-8")
    return str(bundle)
