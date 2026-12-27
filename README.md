# Nginx Reverse Proxy and Load-Balancer Lab

This project runs a static Nginx learning page through three Dockerized Node.js/Express instances. Windows-hosted Nginx terminates HTTPS and load-balances traffic across the instances.

## Live Demo
Visit the live overview page (`index.html` hosted via GitHub Pages): [NGINX Demo Overview](https://264gaurav.github.io/nginx/)

## Project architecture

```text
Browser
  ├── HTTP :80 ──> Nginx ──> 301 redirect to HTTPS
  └── HTTPS :443 ──> Nginx ──> upstream nodejs_cluster
                                  ├── 127.0.0.1:3001 -> Docker App1
                                  ├── 127.0.0.1:3002 -> Docker App2
                                  └── 127.0.0.1:3003 -> Docker App3
```

- HTTP port `80` redirects requests to HTTPS.
- HTTPS port `443` proxies requests to `nodejs_cluster`.
- The upstream servers are Docker host mappings; each container internally listens on port `3000`.
- With no balancing directive, Nginx uses round robin.
- The custom access log identifies the selected upstream and status.

## Repository files

| File | Purpose |
|---|---|
| `Dockerfile` | Builds the Node.js 20 application image |
| `docker-compose.yaml` | Starts `App1`, `App2`, and `App3` on host ports `3001`–`3003` |
| `server.js` | Express server that serves `index.html` and `images/` |
| `index.html` | Nginx Academy learning page |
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

The active configuration uses relative certificate paths:

```nginx
ssl_certificate     certs/nginx-selfsigned.crt;
ssl_certificate_key certs/nginx-selfsigned.key;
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

        ssl_certificate     ../certs/nginx-selfsigned.crt;
        ssl_certificate_key ../certs/nginx-selfsigned.key;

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
| `nginx.exe -t` fails | Confirm `conf/nginx.conf`, `certs/nginx-selfsigned.crt`, and `certs/nginx-selfsigned.key` in the Nginx installation directory. |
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
