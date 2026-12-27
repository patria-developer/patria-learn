#!/usr/bin/env bash
# Makes a fresh Ubuntu 24.04 or 26.04 server ready for Patria Learn. Run it as root:
#
#   bash server/setup-server.sh   or from the PC: bun run server setup
#
# Running it again changes nothing that is already right, so a run that was cut off can just be run again.
# It never turns password sign-ins off unless signing in with a key works.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
# The folder with server.env, above the one this script lies in.
here=$PWD
export DEBIAN_FRONTEND=noninteractive LC_ALL=C.UTF-8
umask 022

changes=0
say() { printf '%s\n' "$*"; }
step() { printf '\n%s\n' "$*"; }
stop() { printf '\nStopped. %s\n' "$*" >&2; exit 1; }
changed() { changes=$((changes + 1)); say "  Changed: $*"; }
same() { say "  Already so: $*"; }
trap 'printf "\nStopped in the middle, at line %s. What is done stays. Fix what is said above and run the setup again.\n" "$LINENO" >&2' ERR

# Writes stdin to a file, whole or not at all. Fails (quietly) when the file already says exactly that.
# It is called inside `if`, where bash goes on after an error: so every step stops the script itself.
write() {
  local file=$1 mode=${2:-644} new
  new=$(mktemp "$file.XXXXXX") || stop "$file couldn't be written."
  cat >"$new" && chmod "$mode" "$new" || { rm -f "$new"; stop "$file couldn't be written. Is the disk full?"; }
  if [[ -f $file ]] && cmp --silent "$new" "$file"; then
    rm -f "$new"
    return 1
  fi
  mv -f "$new" "$file" || stop "$file couldn't be written."
}
setting() {
  local line
  line=$(grep -E "^$1=" server.env 2>/dev/null | tail -n 1 || true)
  line=${line#*=}
  line=${line%$'\r'}
  line=${line#\"}
  line=${line%\"}
  line=${line#\'}
  printf '%s' "${line%"'"}"
}
apt() { apt-get -o DPkg::Lock::Timeout=600 -q "$@"; }
installed() { [[ $(dpkg-query -W -f='${db:Status-Status}' "$1" 2>/dev/null) == installed ]]; }
fetched=
install() {
  local package missing=()
  for package in "$@"; do installed "$package" || missing+=("$package"); done
  ((${#missing[@]})) || return 0
  [[ -n $fetched ]] || apt update >/dev/null
  fetched=yes
  apt install -y --no-install-recommends "${missing[@]}" >/dev/null
  changed "installed ${missing[*]}"
}

((EUID == 0)) || stop "Run this as root."
# shellcheck disable=SC1091
. /etc/os-release
[[ ${ID:-} == ubuntu && ${VERSION_ID:-} =~ ^(24|26)\.04$ ]] || stop "This is made for Ubuntu 24.04 and 26.04 LTS, and this server runs ${PRETTY_NAME:-something else}. Nothing was changed."
[[ $(uname -m) == x86_64 ]] || stop "This server has an $(uname -m) processor. The site is made for Intel and AMD (x86_64): order such a server. Nothing was changed."

step "1. Wait for the server's own first setup, and finish what a cut-off run left"
if command -v cloud-init >/dev/null; then timeout 900 cloud-init status --wait >/dev/null 2>&1 || true; fi
for ((tries = 0; ; tries++)); do
  dpkg --configure -a >/dev/null 2>&1 && break
  ((tries < 120)) || stop "Another program holds Ubuntu's package list. Try again in a few minutes."
  sleep 5
done
say "  Done."

step "2. Clock"
zone=$(setting TIME_ZONE)
zone=${zone:-Asia/Jakarta}
[[ -f /usr/share/zoneinfo/$zone ]] || stop "TIME_ZONE is \"$zone\", which isn't a time zone. Write one such as Asia/Jakarta."
if [[ $(timedatectl show --property=Timezone --value) == "$zone" ]]; then
  same "the server's clock shows the time of $zone"
else
  timedatectl set-timezone "$zone"
  changed "the server's clock now shows the time of $zone, so \"03:00\" means 03:00 there"
fi

step "3. Security updates by themselves"
install ca-certificates curl unattended-upgrades openssl ufw openssh-client
periodic='APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";'
# Docker's packages aren't on Ubuntu's list, so they are added to it. ${distro_codename} is for apt to fill in.
# shellcheck disable=SC2016
ours='// Written by Patria Learn'"'"'s setup.
Unattended-Upgrade::Allowed-Origins { "Docker:${distro_codename}"; };
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:30";'
updates=
if write /etc/apt/apt.conf.d/20auto-upgrades <<<"$periodic"; then updates=yes; fi
if write /etc/apt/apt.conf.d/52patria-upgrades <<<"$ours"; then updates=yes; fi
systemctl enable --now --quiet apt-daily.timer apt-daily-upgrade.timer unattended-upgrades.service
if [[ -n $updates ]]; then changed "security updates of Ubuntu and Docker install themselves, with a restart at 04:30 when one is needed"; else same "security updates install themselves"; fi

step "4. Firewall"
mkdir -p /run/sshd
# The port this very connection came in on, and every port SSH is set to.
ssh_ports=$( (
  sshd -T 2>/dev/null | awk '$1 == "port" { print $2 }'
  if [[ -n ${SSH_CONNECTION:-} ]]; then awk '{ print $4 }' <<<"$SSH_CONNECTION"; fi
) | sort -un)
[[ -n $ssh_ports ]] || ssh_ports=22
# SSH first, and only then is the firewall turned on.
for port in $ssh_ports 80 443; do
  if grep -qx "ufw allow $port/tcp" <<<"$(ufw show added)"; then continue; fi
  ufw allow "$port/tcp" >/dev/null
  changed "the firewall lets port $port in"
done
for port in $ssh_ports; do grep -qx "ufw allow $port/tcp" <<<"$(ufw show added)" || stop "The firewall didn't take the rule for SSH, so it stays off."; done
if grep -q '^Status: active' <<<"$(ufw status)"; then
  same "the firewall is on"
else
  ufw default deny incoming >/dev/null
  ufw default allow outgoing >/dev/null
  ufw --force enable >/dev/null
  changed "the firewall is on. Only SSH and the site's two ports are open"
fi

step "5. Signing in to the server"
keys=/root/.ssh/authorized_keys
conf=/etc/ssh/sshd_config.d/00-patria.conf
reload_ssh() { if systemctl is-active --quiet ssh; then systemctl reload ssh; fi; }
passwords_stay() {
  rm -f "$conf"
  reload_ssh
  say "  Password sign-ins stay ON: $*"
}
# Was this very connection signed in with a password?
by_password() {
  [[ -n ${SSH_CONNECTION:-} ]] || return 1
  local ip port
  read -r ip port _ <<<"$SSH_CONNECTION"
  local accepted
  # Ubuntu 26.04 writes these lines as sshd-session, 24.04 as sshd. Two names here mean either.
  accepted=$(journalctl --quiet --no-pager _COMM=sshd _COMM=sshd-session 2>/dev/null | grep -E "Accepted (password|keyboard-interactive[^ ]*) for " || true)
  [[ $accepted == *"from $ip port $port "* ]]
}
# A key made for this one try signs in to the server from the server itself, then it is removed again.
key_sign_in_works() {
  local try ok=1 port
  port=$(head -n 1 <<<"$ssh_ports")
  try=$(mktemp -d)
  ssh-keygen -q -t ed25519 -N '' -C patria-setup-try -f "$try/key"
  [[ -z $(tail -c 1 "$keys") ]] || echo >>"$keys"
  cat "$try/key.pub" >>"$keys"
  ssh -i "$try/key" -p "$port" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o ConnectTimeout=10 -o LogLevel=ERROR root@127.0.0.1 true </dev/null && ok=0
  sed -i '/ patria-setup-try$/d' "$keys"
  rm -rf "$try"
  return $ok
}
if [[ -f $keys ]]; then sed -i '/ patria-setup-try$/d' "$keys"; fi
if ! ssh-keygen -l -f "$keys" >/dev/null 2>&1; then
  passwords_stay "there is no SSH key in $keys. Add yours, and run the setup again."
elif by_password; then
  passwords_stay "you are signed in with a password right now. Sign in with your key, and run the setup again."
else
  ssh_changed=
  # The first value wins in SSH's settings, and hosting companies often bring a 50-cloud-init.conf that says yes.
  if write "$conf" <<'CONF'; then ssh_changed=yes; fi
# Written by Patria Learn's setup: sign in with a key, not with a password.
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
CONF
  effective=$(sshd -t && sshd -T -C user=root,host=localhost,addr=127.0.0.1)
  if ! grep -qx 'passwordauthentication no' <<<"$effective" || ! grep -qx 'kbdinteractiveauthentication no' <<<"$effective"; then
    passwords_stay "another SSH setting on this server overrules ours. Look in /etc/ssh/sshd_config."
  elif ! grep -qx 'pubkeyauthentication yes' <<<"$effective" || ! grep -qxE 'permitrootlogin (without-password|prohibit-password)' <<<"$effective"; then
    passwords_stay "this server's SSH settings wouldn't let root in with a key. Look in /etc/ssh/sshd_config."
  else
    reload_ssh
    if ! key_sign_in_works; then
      passwords_stay "a try to sign in with a key didn't work."
    elif [[ -n $ssh_changed ]]; then
      changed "signing in to the server only works with a key now, not with a password"
    else
      same "signing in only works with a key"
    fi
  fi
fi

step "6. Docker"
# Has to be there before the first container: one that exists keeps its old way of logging.
mkdir -p /etc/docker
daemon='{
  "live-restore": true,
  "log-driver": "local",
  "log-opts": { "max-size": "20m", "max-file": "5" }
}'
if [[ -f /etc/docker/daemon.json && ! -f /etc/docker/daemon.json.before-patria ]] && ! grep -q '"live-restore"' /etc/docker/daemon.json; then
  cp /etc/docker/daemon.json /etc/docker/daemon.json.before-patria
fi
if write /etc/docker/daemon.json <<<"$daemon"; then changed "Docker keeps the site running while it updates itself, and its logs stay small"; fi
# Ubuntu's own Docker packages get in the way of Docker's.
for package in docker.io docker-compose docker-compose-v2 docker-doc podman-docker containerd runc; do
  if installed "$package"; then
    apt remove -y "$package" >/dev/null
    changed "removed Ubuntu's package $package"
  fi
done
command install -m 0755 -d /etc/apt/keyrings
if [[ ! -s /etc/apt/keyrings/docker.asc ]]; then
  curl -fsSL --retry 5 https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc.part
  chmod 644 /etc/apt/keyrings/docker.asc.part
  mv /etc/apt/keyrings/docker.asc.part /etc/apt/keyrings/docker.asc
fi
rm -f /etc/apt/sources.list.d/docker.list
if write /etc/apt/sources.list.d/docker.sources <<SOURCE; then fetched=; changed "added Docker's own package list"; fi
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: ${VERSION_CODENAME}
Components: stable
Architectures: amd64
Signed-By: /etc/apt/keyrings/docker.asc
SOURCE
install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now --quiet containerd docker
# Asked of the running Docker, so a run that was cut off before the restart still does it.
if [[ $(docker info --format '{{.LoggingDriver}} {{.LiveRestoreEnabled}}') != "local true" ]]; then
  systemctl restart docker
  changed "restarted Docker so it reads its settings"
else
  same "Docker runs with these settings"
fi

step "7. The nightly backup and the sign of life"
units=
for unit in patria-alive.service patria-alive.timer patria-nightly.service patria-nightly.timer; do
  [[ -f timers/$unit ]] || stop "timers/$unit is missing in $here."
  # The files name /opt/patria-learn. When this folder lies elsewhere, they get its name.
  # Not through a pipe: a failure to write would stop only that side of it.
  text=$(sed "s|/opt/patria-learn|$here|g" "timers/$unit") || stop "$unit couldn't be read."
  if write "/etc/systemd/system/$unit" <<<"$text"; then units=yes; fi
done
systemctl daemon-reload
systemctl enable --now --quiet patria-alive.timer patria-nightly.timer
if [[ -n $units ]]; then changed "a backup runs every night at 03:00, and a sign of life goes out every 5 minutes"; else same "both timers are on"; fi

step "8. First sign of life"
if [[ -f server.env ]]; then
  bash "$here/timers/alive.sh" --first
else
  say "  server.env isn't here yet, so none were sent. bun run server setup brings it."
fi

trap - ERR
step "Ready. $changes changes this time."
say "Still to do: put a version online from the PC (bun run release latest), then make the first backup (bun run server nightly). Both checks at your alert service should be green after that."
