# Incluir dentro do servidor HTTPS do guia após revisar a configuração existente.
root /srv/verao-sc/current;
index index.html;
gzip on;
gzip_types text/plain text/css application/javascript image/svg+xml application/xml;
location / { try_files $uri $uri/ =404; add_header Cache-Control "no-cache"; }
location /guias/ { try_files $uri =404; add_header Cache-Control "no-cache"; }
location ~ ^/(fotos|_astro)/ { try_files $uri =404; add_header Cache-Control "public, max-age=31536000, immutable"; }
