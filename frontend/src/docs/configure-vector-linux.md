# How-to: Install and configure Vector with systemd (Linux)

This guide explains how to install Vector, apply the client configuration and set up the service to start automatically with systemd.

> **Tip:** You can skip all these steps by using the automated installer. Go to **Settings → Vector Agent**, select the node to configure and the root node, and download the generated script. Run it with `sudo` and it will handle everything automatically.

## 1) Prerequisites

- Linux with `systemd` (Ubuntu/Debian recommended).
- User with `sudo` privileges.
- Client configuration file (`vector.yaml`) generated from the interface.
- Network connectivity to your backend.

## 2) Install Vector (APT)

```bash
bash -c "$(curl -L https://setup.vector.dev)"
sudo apt update && sudo apt install -y vector
```

Verify the installation:

```bash
vector --version
```

## 3) Copy the client configuration

Use **YAML** (recommended path): `/etc/vector/vector.yaml`.

```bash
sudo mkdir -p /etc/vector
sudo cp ./vector.yaml /etc/vector/vector.yaml
```

## 4) Permissions to read systemd logs (journald)

```bash
sudo usermod -aG systemd-journal vector
sudo mkdir -p /var/lib/vector
sudo chown -R vector:vector /var/lib/vector
```

## 5) Enable Vector with systemd

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now vector.service
```

## 6) Useful operation commands

Restart after changes:

```bash
sudo systemctl restart vector.service
```

Stop / Start manually:

```bash
sudo systemctl stop vector.service
sudo systemctl start vector.service
```
