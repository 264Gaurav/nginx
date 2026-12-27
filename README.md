# Nginx(Engine-X web server) as Reverse Proxy, LB, Gateway and TLS termination etc. handled. 

A static, responsive learning app that explains Nginx concepts with diagrams, configuration examples and practical commands. It is designed around a local Windows Nginx setup with HTTPS and a Node.js upstream cluster.

## 1. Features

- Nginx fundamentals and request lifecycle
- Reverse proxy architecture and `proxy_pass`
- Upstream groups and load-balancing methods
- HTTPS, TLS, certificates and PKI
- Windows installation and PowerShell commands
- Configuration contexts and important directives
- Access-log tracing of selected upstream addresses
- Searchable concept cards, responsive navigation and an interactive quiz
- Uses the supplied explanatory diagrams in the `images/` folder

## 2. Project structure

Keep the app and image assets in this structure:

```text
nginx/
├── nginx.exe
├── conf/
│   └── nginx.conf
├── certs/
│   ├── nginx-selfsigned.crt
│   └── nginx-selfsigned.key
├── logs/
├── html/
│   └── index.html
└── images/
    ├── reverse_proxy.png
    ├── load_balance_algo.png
    ├── HTTPS_secure_conn.png
    ├── SSL_TLS.png
    └── PKI.png
```

The `index.html` in this deliverable references image paths such as `images/reverse_proxy.png`. Put `index.html` and the `images` directory in the same application root, or adjust the relative image paths to match your chosen location.

The image files themselves must be copied from your existing `images` folder. This package does not recreate or replace those diagrams.

## 3. Your Windows environment

The following details reflect the setup provided for this project:

| Item | Value |
|---|---|
| Nginx directory | `C:\Users\gaura\nginx` |
| Nginx executable | `C:\Users\gaura\nginx\nginx.exe` |
| Reported Nginx version | `nginx/1.31.11` |
| OpenSSL installation | `C:\Program Files\OpenSSL-Win64` |
| Certificate directory | `C:\Users\gaura\nginx\certs` |
| Certificate | `nginx-selfsigned.crt` |
| Private key | `nginx-selfsigned.key` |
| Node.js upstreams | `127.0.0.1:3001`, `127.0.0.1:3002`, `127.0.0.1:3003` |

Download Nginx for Windows from the official Nginx download page:

<https://nginx.org/en/download.html>

Download the Windows ZIP package, extract it, and use the extracted directory. In this setup it is located at `C:\Users\gaura\nginx`.

## 4. OpenSSL and self-signed certificate

OpenSSL is installed at:

```text
C:\Program Files\OpenSSL-Win64
```

In PowerShell, locate the OpenSSL configuration file and set `OPENSSL_CONF` for the current PowerShell session:

```powershell
$env:OPENSSL_CONF = (Get-ChildItem "C:\Program Files\OpenSSL-Win64" -Include "openssl.cfg","openssl.cnf" -Recurse | Select-Object -First 1).FullName

$env:OPENSSL_CONF
```

Generate a self-signed certificate and private key:

```powershell
& "C:\Program Files\OpenSSL-Win64\bin\openssl.exe" req -x509 -nodes -days 365 -newkey rsa:2048 -keyout nginx-selfsigned.key -out nginx-selfsigned.crt
```

Run the command from the directory in which you want the generated files to be created. Move the resulting files into:

```text
C:\Users\gaura\nginx\certs\
```

Expected files:

- `nginx-selfsigned.crt` — self-signed X.509 certificate. It contains the public key and certificate identity information.
- `nginx-selfsigned.key` — private key. Keep it confidential and restrict filesystem access.

### Important certificate note

The command above creates a self-signed RSA certificate. For browser hostname verification, the certificate should include a Subject Alternative Name (SAN) matching the hostname used, for example `DNS:localhost`. Older certificates that only set the Common Name may not satisfy modern browser hostname checks.

Because the certificate is self-signed, browsers and clients will not automatically trust it. For local development, you can explicitly trust the certificate in your local environment, or use `curl.exe -k` strictly for a local diagnostic request. Do not use `-k` as a production security setting.

A self-signed certificate is suitable for local learning and controlled testing, not as-is for a public production service.

## 5. Nginx configuration used by this project

The supplied configuration is:

```nginx
worker_processes 1;

events {
    worker_connections 1024;
}

http {
    include mime.types;

    log_format upstream_trace '$remote_addr [$time_local] "$request" '
                              'status=$status -> upstream=$upstream_addr '
                              'upstream_status=$upstream_status';

    access_log logs/access.log upstream_trace;

    upstream nodejs_cluster {
        server 127.0.0.1:3001;
        server 127.0.0.1:3002;
        server 127.0.0.1:3003;
    }

    server {
        listen 443 ssl;
        server_name localhost;

        ssl_certificate     C:/Users/gaura/nginx/certs/nginx-selfsigned.crt;
        ssl_certificate_key C:/Users/gaura/nginx/certs/nginx-selfsigned.key;

        location / {
            proxy_pass http://nodejs_cluster;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
        }
    }

    server {
        listen 80;
        server_name localhost;

        location / {
            return 301 https://$host$request_uri;
        }
    }
}
```

Save the configuration in:

```text
C:\Users\gaura\nginx\conf\nginx.conf
```

### What the configuration does

1. `worker_processes 1` configures one Nginx worker process.
2. `worker_connections 1024` sets the maximum number of simultaneous connections per worker, subject to other operating-system and Nginx limits.
3. `include mime.types` loads MIME type mappings.
4. `log_format upstream_trace` creates a log format that includes the upstream address and upstream response status.
5. `access_log logs/access.log upstream_trace` writes access entries using that format.
6. `upstream nodejs_cluster` defines three Node.js backend servers.
7. `listen 443 ssl` accepts HTTPS connections on port 443.
8. `ssl_certificate` and `ssl_certificate_key` point to the certificate and private key.
9. `proxy_pass http://nodejs_cluster` forwards requests to the upstream group.
10. The port 80 server returns an HTTP 301 redirect to HTTPS.

### Important behavior of this exact configuration

- `location /` proxies every path to the Node.js cluster. It does not serve the static learning page itself.
- With no balancing directive in the upstream block, Nginx uses round robin by default.
- The HTTP redirect uses `https://$host$request_uri`, preserving the request URI.
- The HTTPS server listens on 443; the redirect server listens on 80.
- The config currently forwards `Host` and `X-Real-IP`. It does not currently set `X-Forwarded-For` or `X-Forwarded-Proto`.
- The access log records `$upstream_addr` and `$upstream_status`, helping identify which backend was selected.

If the learning page is to be served by Nginx itself, configure a dedicated static document root/location (or a separate server block) rather than proxying every path to Node.js. For example, a static `location /` can use `root` and `index`, while API paths such as `/api/` can use `proxy_pass`. Do not add that behavior unless it matches the intended application routing.

## 6. Start and manage Nginx on Windows

Open PowerShell:

```powershell
cd C:\Users\gaura\nginx
```

Check the version:

```powershell
.\nginx.exe -v
```

Test configuration syntax and referenced files:

```powershell
.\nginx.exe -t
```

Start Nginx:

```powershell
.\nginx.exe
```

Reload after editing configuration:

```powershell
.\nginx.exe -s reload
```

Gracefully stop Nginx:

```powershell
.\nginx.exe -s quit
```

Stop Nginx immediately:

```powershell
.\nginx.exe -s stop
```

Run `nginx -t` before every reload. If Nginx is already running, reload it rather than starting another instance.

## 7. Run the Node.js backend instances

The Nginx upstream configuration expects three HTTP services to be listening locally:

```text
127.0.0.1:3001
127.0.0.1:3002
127.0.0.1:3003
```

Start one Node.js process on each port. Each process should return a response that identifies its instance so you can see load balancing in action.

For example, a minimal Express instance can use an environment variable for its port and instance name:

```javascript
const express = require("express");

const app = express();
const port = Number(process.env.PORT || 3001);
const instance = process.env.INSTANCE_NAME || `node-${port}`;

app.get("/", (req, res) => {
  res.json({
    message: "Request handled by Node.js",
    instance,
    port
  });
});

app.get("/health", (req, res) => {
  res.json({ status: "UP", instance, port });
});

app.listen(port, "127.0.0.1", () => {
  console.log(`${instance} listening on 127.0.0.1:${port}`);
});
```

Install Express in the backend project:

```powershell
npm init -y
npm install express
```

Start three instances in separate PowerShell terminals, from the backend project directory:

```powershell
$env:PORT=3001; $env:INSTANCE_NAME="node-3001"; node server.js
```

```powershell
$env:PORT=3002; $env:INSTANCE_NAME="node-3002"; node server.js
```

```powershell
$env:PORT=3003; $env:INSTANCE_NAME="node-3003"; node server.js
```

These are example backend commands; they are not part of the Nginx installation itself.

## 8. Test the complete request path

First verify that each backend responds directly:

```powershell
curl.exe http://127.0.0.1:3001/health
curl.exe http://127.0.0.1:3002/health
curl.exe http://127.0.0.1:3003/health
```

Test HTTP redirection:

```powershell
curl.exe -I http://localhost/
```

The expected response is a redirect status such as `301`, with a `Location` header pointing to `https://localhost/`.

Test HTTPS locally:

```powershell
curl.exe -k https://localhost/
```

Repeat the HTTPS request several times:

```powershell
1..9 | ForEach-Object { curl.exe -sk https://localhost/ }
```

With all three upstreams available and no other upstream parameters, requests should ordinarily be distributed round robin. Do not treat a small sample as a guarantee of perfectly equal traffic under real workloads.

Inspect the Nginx access log:

```powershell
Get-Content .\logs\access.log -Tail 30
```

A log entry contains the request status and upstream details, for example:

```text
127.0.0.1 [27/Dec/2026:12:00:00 +0530] "GET / HTTP/1.1" status=200 -> upstream=127.0.0.1:3001 upstream_status=200
```

The exact timestamps, addresses and statuses will depend on your test.

## 9. Troubleshooting

| Symptom | What to check |
|---|---|
| `nginx.exe -t` fails | Read the reported file and line number; verify directive syntax and paths. |
| Certificate file not found | Confirm the `.crt` path and filename exactly. |
| Private key file not found | Confirm the `.key` path and filename exactly. |
| Address/port already in use | Check whether another Nginx process or service is listening on port 80 or 443. |
| Browser shows certificate warning | Expected for an untrusted self-signed certificate; also verify SAN hostname matching and validity. |
| `502 Bad Gateway` | Check that all intended Node.js processes are running on ports 3001–3003 and that Nginx can connect to them. |
| Redirect does not work | Check that the port 80 server block is loaded and that port 80 is available. |
| Access log is missing | Check `logs/access.log`, the Nginx working directory and whether the request reached the configured server. |
| Changes do not appear | Run `nginx -t`, then `nginx -s reload`; check that you edited the active configuration file. |

Useful checks:

```powershell
# Check listeners on ports 80 and 443
Get-NetTCPConnection -State Listen -LocalPort 80,443

# Check Node.js listeners
Get-NetTCPConnection -State Listen -LocalPort 3001,3002,3003

# Inspect Nginx error log
Get-Content .\logs\error.log -Tail 50
```

## 10. Security and production considerations

This project is a local learning environment. Before using a similar design in production:

- Replace the self-signed certificate with a certificate issued by a trusted CA and automate renewal.
- Protect the private key and restrict access to it.
- Use currently supported TLS versions and an appropriately reviewed TLS configuration.
- Configure trusted proxy behavior carefully in the backend; do not blindly trust client-supplied forwarding headers.
- Add appropriate security headers, request-size limits and rate limits based on the application.
- Keep backend ports private and expose only the intended Nginx entry points.
- Plan upstream health monitoring, failure handling, timeouts and retry behavior.
- Protect logs and avoid recording secrets, credentials or sensitive request data.
- Review firewall rules and avoid exposing a development service unintentionally.

## 11. Official references

- Nginx download page: <https://nginx.org/en/download.html>
- Nginx documentation: <https://nginx.org/en/docs/>
- Nginx beginner's guide: <https://nginx.org/en/docs/beginners_guide.html>
- Nginx HTTP load balancing: <https://nginx.org/en/docs/http/load_balancing.html>
- Nginx reverse proxy module: <https://nginx.org/en/docs/http/ngx_http_proxy_module.html>
- Nginx SSL module: <https://nginx.org/en/docs/http/ngx_http_ssl_module.html>

---

**Note:** This guide documents the configuration and environment details supplied for this project. Validate the actual configuration and test each backend on your machine before relying on the described behavior.