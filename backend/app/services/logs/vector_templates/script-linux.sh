#!/bin/bash
# ==============================================================================
# Secure auto-installation script for the Vector Agent for Tailyze
# ==============================================================================

# Stop the script if a command fails (-e) or a pipe fails (-o pipefail)
set -e
set -o pipefail

CLIENT_ID="{node_id}"
BACKEND_IP="{backend_ip}"
TMP_CONFIG="/tmp/vector_tailyze_temp.yaml"

echo "🚀 Iniciando configuración de Vector para el nodo: $CLIENT_ID"

# Check for superuser privileges
if [[ $EUID -ne 0 ]]; then
   echo "❌ Error: Este script debe ejecutarse con permisos de administrador."
   exit 1
fi

# Ensure minimum dependencies are present
if ! command -v curl >/dev/null 2>&1; then
    echo "❌ Error: Dependencia requerida (curl)."
    exit 1
fi

if ! command -v systemctl >/dev/null 2>&1; then
    echo "❌ Error: Este sistema no parece usar systemd (systemctl no disponible)."
    exit 1
fi

# Install Vector (idempotent)
echo " 1/5 - Verificando binarios de Vector..."
if ! command -v vector &> /dev/null; then
    echo "   Descargando e instalando Vector oficial..."
    curl --proto '=https' --tlsv1.2 -sSfL https://setup.vector.dev | bash > /dev/null 2>&1
    apt-get install -y vector > /dev/null 2>&1
else
    echo "   ✅ Vector ya está instalado (Versión: $(vector --version | head -n 1 | awk '{print $2}'))."
fi

# Generate and VALIDATE the configuration
echo " 2/5 - Generando configuración local de Vector..."
cat > "$TMP_CONFIG" <<EOF
sources:
  system_logs:
    type: journald
    include_matches:
      SYSLOG_IDENTIFIER: ["tailscaled"]
    current_boot_only: true

transforms:
  only_tailscaled:
    type: remap
    inputs:
      - system_logs
    source: |
      . = {
        "timestamp": .timestamp,
        "user_uid": ._UID,
        "process": ._SYSTEMD_UNIT || .SYSLOG_IDENTIFIER || "tailscaled.service",
        "message_info": .message,
        "node_id": "${CLIENT_ID}",
        "priority": .PRIORITY
      }

sinks:
  http:
    type: http
    inputs:
      - only_tailscaled
    uri: http://${BACKEND_IP}/vector/ingest
    method: post
    encoding:
      codec: json
    compression: gzip
    batch:
      max_events: 50
      timeout_secs: 5
EOF

echo " 3/5 - Validando la seguridad del archivo de configuración..."
if ! vector validate "$TMP_CONFIG" > /dev/null 2>&1; then
    echo "❌ Error: La configuración generada no es válida."
    echo "   Se ha abortado la instalación para evitar romper el servicio actual."
    rm -f "$TMP_CONFIG"
    exit 1
fi

# If valid, move it to the official path
mkdir -p /etc/vector
mv "$TMP_CONFIG" /etc/vector/vector.yaml

# Systemd (Journald) read permissions
echo " 4/5 - Asignando permisos de lectura de logs..."
if id -u vector >/dev/null 2>&1; then
    # Try to add to common log groups, silently ignoring errors if they don't exist (|| true)
    getent group systemd-journal >/dev/null 2>&1 && usermod -aG systemd-journal vector || true
    getent group adm >/dev/null 2>&1 && usermod -aG adm vector || true

    # Ensure Vector owns its temporary data directory
    mkdir -p /var/lib/vector
    chown -R vector:vector /var/lib/vector
else
    echo "⚠️ Advertencia: El usuario del sistema 'vector' no existe."
fi

# Restart and verify actual service status
echo " 5/5 - Reiniciando el servicio en segundo plano..."
systemctl daemon-reload
systemctl enable vector.service > /dev/null 2>&1
systemctl restart vector.service

# Wait 2 seconds to detect a crash on startup
sleep 2

if systemctl is-active --quiet vector.service; then
    echo "=============================================================================="
    echo "✅ ¡ÉXITO! El Agente Vector está corriendo perfectamente."
    echo "📡 Nodo conectado: $CLIENT_ID"
    echo "🎯 Destino: $BACKEND_IP"
    echo "=============================================================================="
else
    echo "❌ Error: Vector se instaló pero el servicio falló al intentar arrancar."
    echo "   Puedes ver el motivo del fallo ejecutando: sudo journalctl -u vector.service -n 20 --no-pager"
    exit 1
fi
