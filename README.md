# Nginx Reverse Proxy and Load-Balancer Lab

This project runs a static Nginx learning page through three Dockerized Node.js/Express instances. Windows-hosted Nginx terminates HTTPS and load-balances traffic across the instances.

## Live Demo
Visit the live overview page (`index.html` hosted via GitHub Pages): [NGINX Demo Overview](https://264gaurav.github.io/nginx/)

## Learn from the app

Open the hosted app or `index.html` locally, then use these direct topic links:

| Topic | App section |
|---|---|
| Overview and request flow | [Overview](https://264gaurav.github.io/nginx/#overview) · [Request flow](https://264gaurav.github.io/nginx/#request-flow) |
| Basics and nginx.conf contexts | [Basics](https://264gaurav.github.io/nginx/#basics) · [Configuration](https://264gaurav.github.io/nginx/#configuration) |
| Reverse proxy and one entry point | [Reverse proxy](https://264gaurav.github.io/nginx/#reverse-proxy) · [One entry point](https://264gaurav.github.io/nginx/#one-entrypoint) |
| Intelligent routing and API gateway | [Routing, gateway concepts, and live API console](https://264gaurav.github.io/nginx/#intelligent-routing) |
| Load balancing and hashing | [Load balancing](https://264gaurav.github.io/nginx/#load-balancing) |
| L4/L7, caching and transfer optimization | [L4 & L7](https://264gaurav.github.io/nginx/#l4-l7) · [Caching](https://264gaurav.github.io/nginx/#caching) · [Compression](https://264gaurav.github.io/nginx/#compression) · [Segmentation](https://264gaurav.github.io/nginx/#segmentation) |
| HTTPS and certificates | [HTTPS/TLS](https://264gaurav.github.io/nginx/#https) · [PKI](https://264gaurav.github.io/nginx/#pki) |
| Kubernetes, AWS and microservices | [Kubernetes/Ingress](https://264gaurav.github.io/nginx/#kubernetes-ingress) · [Intelligent routing](https://264gaurav.github.io/nginx/#intelligent-routing) |
| Windows setup and verification | [Windows setup](https://264gaurav.github.io/nginx/#windows) · [Logging](https://264gaurav.github.io/nginx/#logging) |

## Project architecture

```text
Browser
  ├── HTTP :80 ──> Nginx ──> 301 redirect to HTTPS
  └── HTTPS :443 ──> Nginx
                    ├── /healthz ─────────────> direct JSON response
                    ├── /api/v1/* ───────────> api_v1_backend (round robin)
                    │                            ├── 127.0.0.1:3001 -> App1
                    │                            ├── 127.0.0.1:3002 -> App2
                    │                            └── 127.0.0.1:3003 -> App3
                    └── / and /health ───────> nodejs_cluster (ip_hash)
                                                 └── same three Docker instances
```

- HTTP port `80` redirects requests to HTTPS.
- HTTPS port `443` serves `/healthz` directly and proxies application/API traffic to the Docker host mappings.
- `/api/v1/*` uses the dedicated `api_v1_backend` pool with round-robin distribution.
- `/` and `/health` use `nodejs_cluster` with `ip_hash`, giving the same client IP affinity to the same backend while the upstream set is stable.
- Each container internally listens on port `3000`; Docker publishes them as host ports `3001`, `3002`, and `3003`.
- The API and general locations apply separate rate-limit zones, forward client/proxy headers, and set proxy timeouts.

## Repository files

| File | Purpose |
|---|---|
| `Dockerfile` | Builds the Node.js 20 application image |
| `docker-compose.yaml` | Starts `App1`, `App2`, and `App3` on host ports `3001`–`3003` |
| `server.js` | Express health, API, JSON echo, and static learning-page server |
| `index.html` | Nginx Academy page, including routing concepts and an in-page API gateway console |
| `nginx.conf` | Windows Nginx reverse-proxy, TLS, redirect, and logging configuration |
| `images/` | Diagrams used by `index.html` |

## Windows Nginx location

Use a Windows user-profile-relative installation path:

```text
%USERPROFILE%\nginx\nginx.exe
%USERPROFILE%\nginx\conf\nginx.conf
%USERPROFILE%\nginx\certs\nginx-selfsigned.crt
%USERPROFILE%\nginx\certs\nginx-selfsigned.key
%USERPROFILE%\nginx\logs\access.log
```

`%USERPROFILE%` resolves to the current Windows user profile, such as `C:\Users\<username>`. This README intentionally does not include a machine-specific username. The repository configuration is expected to be used from the Nginx installation directory, whose local `nginx.exe` should be:

```text
C:\Users\<username>\nginx\nginx.exe
```

You can resolve the folder safely in PowerShell:

```powershell
$NginxHome = Join-Path $env:USERPROFILE "nginx"
Set-Location $NginxHome
.\nginx.exe -v
```

## Start the Docker backends

From this repository:

```powershell
docker compose up --build -d
docker compose ps
```

Test each host mapping:

```powershell
curl.exe http://127.0.0.1:3001/
curl.exe http://127.0.0.1:3002/
curl.exe http://127.0.0.1:3003/
```

Stop the containers:

```powershell
docker compose down
```

## Configure HTTPS

The active configuration uses sibling certificate paths relative to `conf/nginx.conf`:

```nginx
ssl_certificate     ../certs/nginx-selfsigned.crt;
ssl_certificate_key ../certs/nginx-selfsigned.key;
```

Place those files in:

```text
%USERPROFILE%\nginx\certs\nginx-selfsigned.crt
%USERPROFILE%\nginx\certs\nginx-selfsigned.key
```

Create a local self-signed certificate and key with OpenSSL:

```powershell
$env:OPENSSL_CONF = (Get-ChildItem "C:\Program Files\OpenSSL-Win64" -Include "openssl.cfg","openssl.cnf" -Recurse | Select-Object -First 1).FullName

$certDir = Join-Path $env:USERPROFILE "nginx\certs"
New-Item -ItemType Directory -Force $certDir | Out-Null
Set-Location $certDir

& "C:\Program Files\OpenSSL-Win64\bin\openssl.exe" req -x509 -nodes -days 365 -newkey rsa:2048 `
  -keyout nginx-selfsigned.key -out nginx-selfsigned.crt `
  -subj "/CN=localhost" `
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

The private key is secret and must not be committed or published. This self-signed setup is for local learning only.

## Install the configuration

Copy the repository configuration to the Windows Nginx installation:

```powershell
$NginxHome = Join-Path $env:USERPROFILE "nginx"
Copy-Item .\nginx.conf (Join-Path $NginxHome "conf\nginx.conf")
Set-Location $NginxHome
```

The active configuration is:

```nginx
worker_processes 1;

http {
    include mime.types;

    log_format upstream_trace '$remote_addr [$time_local] id=$request_id "$request" '
                              'status=$status bytes=$body_bytes_sent '
                              'rt=${request_time}s urt=${upstream_response_time}s -> '
                              'upstream=$upstream_addr upstream_status=$upstream_status '
                              'ua="$http_user_agent"';

    access_log logs/access.log upstream_trace;

    limit_req_zone $binary_remote_addr zone=api_v1_limit:10m rate=30r/s;
    limit_req_zone $binary_remote_addr zone=edge_limit:10m rate=60r/s;
    limit_req_status 429;

    upstream nodejs_cluster {
        ip_hash;
        server 127.0.0.1:3001 max_fails=3 fail_timeout=30s;
        server 127.0.0.1:3002 max_fails=3 fail_timeout=30s;
        server 127.0.0.1:3003 max_fails=3 fail_timeout=30s;
    }

    upstream api_v1_backend {
        server 127.0.0.1:3001 max_fails=3 fail_timeout=30s;
        server 127.0.0.1:3002 max_fails=3 fail_timeout=30s;
        server 127.0.0.1:3003 max_fails=3 fail_timeout=30s;
    }

    server {
        listen 443 ssl;
        server_name localhost;

        ssl_certificate     ../certs/nginx-selfsigned.crt;
        ssl_certificate_key ../certs/nginx-selfsigned.key;
        ssl_protocols       TLSv1.2 TLSv1.3;

        location = /healthz {
            access_log off;
            add_header Content-Type application/json always;
            return 200 '{"status":"ok","gateway":"nginx"}';
        }

        location /api/v1/ {
            limit_req zone=api_v1_limit burst=60 nodelay;
            proxy_pass http://api_v1_backend;
            proxy_set_header X-Request-ID $request_id;
            proxy_set_header X-API-Gateway "nginx-edge";
            proxy_set_header X-Forwarded-For $remote_addr;
            proxy_set_header X-Forwarded-Proto $scheme;
        }

        location / {
            limit_req zone=edge_limit burst=120 nodelay;
            proxy_pass http://nodejs_cluster;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Request-ID $request_id;
        }
    }

    server {
        listen 80;
        server_name localhost;
        return 301 https://$host$request_uri;
    }
}
```

## Start and manage Nginx

Run these commands from `%USERPROFILE%\nginx`:

```powershell
Set-Location (Join-Path $env:USERPROFILE "nginx")

.\nginx.exe -v
.\nginx.exe -t
.\nginx.exe
.\nginx.exe -s reload
.\nginx.exe -s quit
.\nginx.exe -s stop
```

Run `nginx.exe -t` before every reload. Reload an existing Nginx process rather than starting another instance.

## Logs and Req/Res Tracks

- **Request and upstream tracing:** `nginx.conf` uses the `upstream_trace` format to log the client IP, Nginx request ID, HTTP status, response-byte count, total and upstream response times, selected upstream (`127.0.0.1:3001`–`3003`), upstream status, and User-Agent.
- **Log retention (3-day external cleanup):** Nginx does not expire logs on its own. See [docs/cleanup-nginx-logs.ps1.txt](docs/cleanup-nginx-logs.ps1.txt) for the copy-pasteable Windows PowerShell setup (`cleanup-nginx-logs.ps1`, kept locally next to `nginx.exe`) and Task Scheduler steps.

## Test the request path

Test the redirect:

```powershell
curl.exe -I http://localhost/
```

Expected: `301` with `Location: https://localhost/`.

Test HTTPS locally. `-k` disables certificate verification only for this local diagnostic request:

```powershell
curl.exe -k https://localhost/
```

Exercise repeated requests:

```powershell
1..9 | ForEach-Object { curl.exe -sk https://localhost/ }
```

Inspect upstream tracing:

```powershell
Set-Location (Join-Path $env:USERPROFILE "nginx")
Get-Content .\logs\access.log -Tail 30
```

A request may appear as:

```text
127.0.0.1 [27/Dec/2026:12:00:00 +0530] "GET / HTTP/1.1" status=200 -> upstream=127.0.0.1:3002 upstream_status=200
```

## Troubleshooting

| Symptom | Check |
|---|---|
| `nginx.exe -t` fails | Confirm `conf/nginx.conf`, `../certs/nginx-selfsigned.crt`, and `../certs/nginx-selfsigned.key` under the Nginx installation. |
| Port 80 or 443 unavailable | Find listeners with `Get-NetTCPConnection -State Listen -LocalPort 80,443`. |
| `502 Bad Gateway` | Run `docker compose ps` and verify host ports `3001`–`3003`. |
| Certificate warning | For local development, verify the SAN and explicitly trust the certificate locally. |
| Reload does not take effect | Run `nginx.exe -t`, then `nginx.exe -s reload`, and confirm the active configuration file was edited. |

Useful log command:

```powershell
Set-Location (Join-Path $env:USERPROFILE "nginx")
Get-Content .\logs\error.log -Tail 50
```

## Security notes

- Never commit or publish `nginx-selfsigned.key`.
- Use a certificate issued for the real hostname by a trusted certificate authority in production.
- Restrict access to private keys and logs.
- Keep backend ports private unless host access is required.
- Review forwarded headers, TLS policy, security headers, limits, health checks, retries, and firewall rules before production use.

## Official references

- Nginx download: <https://nginx.org/en/download.html>
- Nginx documentation: <https://nginx.org/en/docs/> 
- Load balancing: <https://nginx.org/en/docs/http/load_balancing.html>
- Reverse proxy module: <https://nginx.org/en/docs/http/ngx_http_proxy_module.html>
- SSL/TLS module: <https://nginx.org/en/docs/http/ngx_http_ssl_module.html>

## API gateway demo

Open `https://localhost/#intelligent-routing` after starting Docker and Nginx. The section titled **Intelligent Routing & API Gateway** contains a live browser console for `/healthz`, repeated `/api/v1/status` requests, and `/api/v1/echo`. The console shows status, elapsed time, request ID, and JSON response data in the page. If the browser warns about the self-signed certificate, approve it only for this local learning endpoint.

Nginx exposes these gateway endpoints on HTTPS:

| Endpoint | Purpose |
|---|---|
| `GET https://localhost/healthz` | Gateway liveness; handled directly by Nginx and not proxied |
| `GET https://localhost/api/v1/status` | Demonstrates API routing and round-robin upstream selection |
| `POST https://localhost/api/v1/echo` | Demonstrates JSON proxying and request/response correlation |
| `GET https://localhost/health` | Proxied health check from a selected Docker backend |
| `GET https://localhost/` | Nginx html app served by the selected Docker backend |

The `/api/v1/` location in `nginx.conf` adds a dedicated rate limit, forwards correlation and client headers, applies proxy timeouts, and sends requests to `api_v1_backend`. That upstream pool uses round robin, so repeated `/api/v1/status` calls should rotate among `App1`, `App2`, and `App3`.

```powershell
# Gateway itself
curl.exe -k https://localhost/healthz

# Repeated API calls to observe load balancing
1..6 | ForEach-Object {
  curl.exe -ks https://localhost/api/v1/status
}

# Echo a JSON body through the gateway
'{"message":"hello","version":1}' |
  curl.exe -ks -H "Content-Type: application/json" --data-binary '@-' https://localhost/api/v1/echo

# Unknown API paths return JSON 404
curl.exe -k https://localhost/api/v1/missing

# Direct Docker backend health checks
curl.exe http://127.0.0.1:3001/health
curl.exe http://127.0.0.1:3002/health
curl.exe http://127.0.0.1:3003/health
```

Proxied API responses include `X-Request-ID`, and their JSON body reports the selected `app`, container port, gateway marker, and request ID. Compare these values with `Get-Content` output from `logs/access.log` and the Docker container logs.

```powershell
Get-Content (Join-Path $env:USERPROFILE "nginx\logs\access.log") -Tail 30
docker compose logs --tail=30
```

The general `/` route still uses `ip_hash` for client-IP affinity. The `/api/v1/` route deliberately uses round robin so API gateway load balancing can be demonstrated clearly.
